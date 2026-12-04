import type { SupabaseClient } from '@supabase/supabase-js'
import { getAdminUser, type AdminUserRow } from '@/lib/admin/users'
import { getBuNairaValue } from '@/lib/bu-rate'
import { refereeActivityBu, settlePendingForReferrer } from '@/lib/referrals'
import { REFERRAL_QUALIFY_BU, REFERRAL_REWARD_BU } from '@/lib/referrals-shared'
import { displayNameFromUser, walletNaira } from '@/lib/admin/platform'

export type AdminReferralPerson = {
  id: string
  name: string
  phone: string | null
  email: string | null
  code: string | null
  naira: number
  bu: number
}

export type AdminReferredUser = {
  referral_id: string
  id: string
  name: string
  phone: string | null
  email: string | null
  naira: number
  bu: number
  funded_bu: number
  spent_bu: number
  /** Max of fund / spend — display helper; payout uses OR against qualify_bu. */
  volume_bu: number
  status: string
  reward_bu: number
  joined_at: string | null
  qualified: boolean
}

export type AdminUserReferralGraph = {
  code: string | null
  reward_bu: number
  qualify_bu: number
  earned_bu: number
  referred_count: number
  referrer: AdminReferralPerson | null
  referred: AdminReferredUser[]
  settled_now?: number
}

function personFromAdmin(row: AdminUserRow, code: string | null = null): AdminReferralPerson {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    code,
    naira: row.naira,
    bu: row.bu,
  }
}

async function loadWalletMap(db: SupabaseClient, userIds: string[]) {
  const map = new Map<string, number>()
  if (!userIds.length) return map
  const wallets = await db.from('wallets').select('user_id, balance, naira').in('user_id', userIds)
  for (const row of (wallets.data ?? []) as Array<Record<string, unknown>>) {
    const id = String(row.user_id ?? '')
    if (!id) continue
    map.set(id, Number(row.naira ?? row.balance ?? walletNaira(row)) || 0)
  }
  return map
}

async function loadUserMap(db: SupabaseClient, userIds: string[]) {
  const map = new Map<string, Record<string, unknown>>()
  if (!userIds.length) return map
  const users = await db
    .from('users')
    .select('id, first_name, last_name, account_name, email, phone_number, phone')
    .in('id', userIds)
  for (const row of (users.data ?? []) as Array<Record<string, unknown>>) {
    const id = String(row.id ?? '')
    if (id) map.set(id, row)
  }
  // Fallback for accounts that only exist on profiles.
  const missing = userIds.filter((id) => !map.has(id))
  if (missing.length) {
    const profiles = await db.from('profiles').select('id, display_name, email, phone, phone_e164').in('id', missing)
    for (const row of (profiles.data ?? []) as Array<Record<string, unknown>>) {
      const id = String(row.id ?? '')
      if (!id || map.has(id)) continue
      map.set(id, {
        id,
        account_name: row.display_name,
        email: row.email,
        phone_number: row.phone_e164 ?? row.phone,
      })
    }
  }
  return map
}

/** Full referral graph for Super Admin: who invited this user, and who they invited. */
export async function getAdminUserReferralGraph(
  db: SupabaseClient,
  userId: string,
): Promise<AdminUserReferralGraph> {
  // Pay any missed rewards for this referrer before building the graph.
  const settledNow = await settlePendingForReferrer(db, userId).catch(() => 0)

  const rate = getBuNairaValue() || 1
  const [codeRow, asReferee, asReferrer, paidRows] = await Promise.all([
    db.from('bu_referral_codes').select('code').eq('user_id', userId).maybeSingle(),
    db
      .from('bu_referrals')
      .select('id, referrer_id, code, status, reward_bu, created_at')
      .eq('referee_id', userId)
      .maybeSingle(),
    db
      .from('bu_referrals')
      .select('id, referee_id, code, status, reward_bu, created_at')
      .eq('referrer_id', userId)
      .order('created_at', { ascending: false })
      .limit(200),
    db.from('bu_referrals').select('reward_bu').eq('referrer_id', userId).eq('status', 'paid'),
  ])

  let referrer: AdminReferralPerson | null = null
  if (asReferee.data?.referrer_id) {
    const referrerId = String(asReferee.data.referrer_id)
    const listed = await getAdminUser(db, referrerId)
    if (listed) {
      referrer = personFromAdmin(listed, String(asReferee.data.code ?? '') || null)
    } else {
      referrer = {
        id: referrerId,
        name: 'Unknown referrer',
        phone: null,
        email: null,
        code: String(asReferee.data.code ?? '') || null,
        naira: 0,
        bu: 0,
      }
    }
  }

  const referredRows = (asReferrer.data ?? []) as Array<Record<string, unknown>>
  const refereeIds = referredRows.map((row) => String(row.referee_id ?? '')).filter(Boolean)
  const [userMap, walletMap] = await Promise.all([loadUserMap(db, refereeIds), loadWalletMap(db, refereeIds)])

  const activities = await Promise.all(refereeIds.map((id) => refereeActivityBu(db, id)))
  const activityById = new Map(refereeIds.map((id, i) => [id, activities[i]]))

  const referred: AdminReferredUser[] = []
  for (const row of referredRows) {
    const id = String(row.referee_id ?? '')
    if (!id) continue
    const profile = userMap.get(id) ?? { id }
    const naira = walletMap.get(id) ?? 0
    const activity = activityById.get(id) ?? { fundedBu: 0, spentBu: 0 }
    const volumeBu = Math.max(activity.fundedBu, activity.spentBu)
    const status = String(row.status ?? 'pending')
    const meetsQualify =
      activity.fundedBu + 1e-9 >= REFERRAL_QUALIFY_BU || activity.spentBu + 1e-9 >= REFERRAL_QUALIFY_BU
    referred.push({
      referral_id: String(row.id ?? ''),
      id,
      name: displayNameFromUser(profile),
      phone:
        profile.phone_number == null && profile.phone == null
          ? null
          : String(profile.phone_number ?? profile.phone ?? ''),
      email: profile.email == null ? null : String(profile.email),
      naira,
      bu: naira / rate,
      funded_bu: activity.fundedBu,
      spent_bu: activity.spentBu,
      volume_bu: volumeBu,
      status,
      reward_bu: Number(row.reward_bu ?? REFERRAL_REWARD_BU) || REFERRAL_REWARD_BU,
      joined_at: row.created_at ? String(row.created_at) : null,
      qualified: status === 'paid' || meetsQualify,
    })
  }

  const earnedBu = ((paidRows.data ?? []) as Array<Record<string, unknown>>).reduce(
    (sum, row) => sum + Number(row.reward_bu ?? 0),
    0,
  )

  return {
    code: codeRow.data?.code ? String(codeRow.data.code) : null,
    reward_bu: REFERRAL_REWARD_BU,
    qualify_bu: REFERRAL_QUALIFY_BU,
    earned_bu: earnedBu,
    referred_count: referred.length,
    referrer,
    referred,
    settled_now: settledNow,
  }
}

/** Lightweight summary for the user detail cards (no per-referee volume scan). */
export async function getAdminUserReferralSummary(db: SupabaseClient, userId: string) {
  const [codeRow, asReferee, countRes, paidRows] = await Promise.all([
    db.from('bu_referral_codes').select('code').eq('user_id', userId).maybeSingle(),
    db
      .from('bu_referrals')
      .select('referrer_id, code')
      .eq('referee_id', userId)
      .maybeSingle(),
    db
      .from('bu_referrals')
      .select('id', { count: 'exact', head: true })
      .eq('referrer_id', userId),
    db.from('bu_referrals').select('reward_bu').eq('referrer_id', userId).eq('status', 'paid'),
  ])

  let referrer: AdminReferralPerson | null = null
  if (asReferee.data?.referrer_id) {
    const referrerId = String(asReferee.data.referrer_id)
    const listed = await getAdminUser(db, referrerId)
    referrer = listed
      ? personFromAdmin(listed, String(asReferee.data.code ?? '') || null)
      : {
          id: referrerId,
          name: 'Unknown referrer',
          phone: null,
          email: null,
          code: String(asReferee.data.code ?? '') || null,
          naira: 0,
          bu: 0,
        }
  }

  const earnedBu = ((paidRows.data ?? []) as Array<Record<string, unknown>>).reduce(
    (sum, row) => sum + Number(row.reward_bu ?? 0),
    0,
  )

  return {
    code: codeRow.data?.code ? String(codeRow.data.code) : null,
    reward_bu: REFERRAL_REWARD_BU,
    qualify_bu: REFERRAL_QUALIFY_BU,
    earned_bu: earnedBu,
    referred_count: countRes.count ?? 0,
    referrer,
  }
}
