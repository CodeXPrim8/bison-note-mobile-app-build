import type { SupabaseClient } from '@supabase/supabase-js'
import { ApiError } from '@/lib/api/errors'
import { buFromNaira, nairaFromBu } from '@/lib/bu-rate'
import { moveLiveWallet } from '@/lib/wallet/move'
import {
  REFERRAL_QUALIFY_BU,
  REFERRAL_REWARD_BU,
  normalizeReferralCode,
} from '@/lib/referrals-shared'

export { REFERRAL_REWARD_BU, REFERRAL_QUALIFY_BU, normalizeReferralCode as normalizeCode }

function makeCode(userId: string) {
  const compact = userId.replace(/-/g, '').toUpperCase()
  const chunk = (compact.slice(0, 4) + compact.slice(-4)).slice(0, 8)
  return `BU${chunk}`
}

export async function ensureReferralCode(db: SupabaseClient, userId: string) {
  const existing = await db.from('bu_referral_codes').select('code').eq('user_id', userId).maybeSingle()
  if (existing.data?.code) return String(existing.data.code)

  let code = makeCode(userId)
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const clash = await db.from('bu_referral_codes').select('user_id').eq('code', code).maybeSingle()
    if (!clash.data) {
      const inserted = await db.from('bu_referral_codes').insert({ user_id: userId, code }).select('code').maybeSingle()
      if (!inserted.error && inserted.data?.code) return String(inserted.data.code)
      if (inserted.error && !/duplicate|unique/i.test(inserted.error.message)) {
        throw new ApiError(500, 'REFERRAL_CODE_FAILED', inserted.error.message)
      }
    }
    code = `BU${Math.random().toString(36).slice(2, 8).toUpperCase()}`
  }
  throw new ApiError(500, 'REFERRAL_CODE_FAILED', 'Could not create a referral code.')
}

export async function findReferrerByCode(db: SupabaseClient, rawCode: string) {
  const code = normalizeReferralCode(rawCode)
  if (code.length < 4) return null
  const row = await db.from('bu_referral_codes').select('user_id, code').eq('code', code).maybeSingle()
  if (!row.data?.user_id) return null
  return { userId: String(row.data.user_id), code: String(row.data.code) }
}

export async function getReferralStats(db: SupabaseClient, userId: string) {
  const code = await ensureReferralCode(db, userId)
  const [list, countRes, paidRes, alreadyReferred] = await Promise.all([
    db
      .from('bu_referrals')
      .select('id, referee_id, reward_bu, status, created_at, code')
      .eq('referrer_id', userId)
      .order('created_at', { ascending: false })
      .limit(50),
    db
      .from('bu_referrals')
      .select('id', { count: 'exact', head: true })
      .eq('referrer_id', userId),
    db.from('bu_referrals').select('reward_bu').eq('referrer_id', userId).eq('status', 'paid'),
    db.from('bu_referrals').select('id').eq('referee_id', userId).maybeSingle(),
  ])
  const rows = (list.data ?? []) as Array<Record<string, unknown>>
  const earnedBu = ((paidRes.data ?? []) as Array<Record<string, unknown>>).reduce(
    (sum, row) => sum + Number(row.reward_bu ?? 0),
    0,
  )
  const refereeIds = rows
    .map((row) => String(row.referee_id ?? ''))
    .filter(Boolean)
  const nameById = new Map<string, string>()
  if (refereeIds.length) {
    const [usersRes, profilesRes] = await Promise.all([
      db
        .from('users')
        .select('id, first_name, last_name, account_name, phone_number, phone')
        .in('id', refereeIds),
      db.from('profiles').select('id, display_name, phone, phone_e164').in('id', refereeIds),
    ])
    for (const row of (usersRes.data ?? []) as Array<Record<string, unknown>>) {
      const id = String(row.id ?? '')
      if (!id) continue
      const name = String(row.account_name ?? `${row.first_name ?? ''} ${row.last_name ?? ''}`).trim()
      const phone = String(row.phone_number ?? row.phone ?? '').trim()
      nameById.set(id, name || (phone ? `Friend ···${phone.slice(-4)}` : 'Friend'))
    }
    for (const row of (profilesRes.data ?? []) as Array<Record<string, unknown>>) {
      const id = String(row.id ?? '')
      if (!id || nameById.has(id)) continue
      const name = String(row.display_name ?? '').trim()
      const phone = String(row.phone_e164 ?? row.phone ?? '').trim()
      nameById.set(id, name || (phone ? `Friend ···${phone.slice(-4)}` : 'Friend'))
    }
  }
  return {
    code,
    link_path: `/r/${code}`,
    reward_bu: REFERRAL_REWARD_BU,
    qualify_bu: REFERRAL_QUALIFY_BU,
    earned_bu: earnedBu,
    referral_count: countRes.count ?? rows.length,
    already_referred: Boolean(alreadyReferred.data?.id),
    referrals: rows.map((row) => {
      const refereeId = String(row.referee_id ?? '')
      return {
        id: String(row.id),
        reward_bu: Number(row.reward_bu ?? 0),
        status: String(row.status ?? 'pending'),
        created_at: String(row.created_at ?? ''),
        friend_label: nameById.get(refereeId) || 'Friend',
      }
    }),
  }
}

function asMeta(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  return {}
}

function isDepositCredit(type: string, meta: Record<string, unknown>, direction?: string) {
  const requested = String(meta.requested_type ?? meta.kind ?? '').toLowerCase()
  const t = type.toLowerCase()
  const dir = String(direction ?? '').toLowerCase()
  if (dir && dir !== 'credit') return false
  return (
    t === 'deposit' ||
    requested === 'deposit' ||
    requested === 'wallet_topup' ||
    requested === 'bank_topup'
  )
}

function isSpendDebit(type: string, meta: Record<string, unknown>, direction?: string) {
  const t = type.toLowerCase()
  const dir = String(direction ?? meta.direction ?? '').toLowerCase()
  if (dir === 'debit') return true
  return ['withdrawal', 'spray', 'purchase', 'ticket_purchase', 'pos_sale', 'bu_transfer', 'wallet_debit'].includes(t)
}

function fundKey(row: Record<string, unknown>, prefix: string) {
  const meta = asMeta(row.metadata)
  const ref = String(row.reference ?? meta.reference ?? meta.payment_id ?? meta.move_id ?? '').trim()
  if (ref) return `ref:${ref}`
  return `${prefix}:${String(row.id ?? '')}`
}

/** Funded (top-ups) and spent (outbound) ɃU for referral qualification. Merges ledger + transactions. */
export async function refereeActivityBu(db: SupabaseClient, refereeId: string) {
  const [ledgerRes, txRes] = await Promise.all([
    db
      .from('bu_wallet_ledger')
      .select('id, naira, direction, type, metadata, reference')
      .eq('user_id', refereeId)
      .order('created_at', { ascending: false })
      .limit(2000),
    db
      .from('bu_transactions')
      .select('id, amount, type, metadata')
      .eq('user_id', refereeId)
      .order('created_at', { ascending: false })
      .limit(1000),
  ])

  let fundedBu = 0
  let spentBu = 0
  const seenFund = new Set<string>()
  const seenSpend = new Set<string>()

  for (const row of (ledgerRes.error ? [] : (ledgerRes.data ?? [])) as Array<Record<string, unknown>>) {
    const naira = Number(row.naira ?? 0)
    if (!Number.isFinite(naira) || naira <= 0) continue
    const bu = buFromNaira(naira)
    const type = String(row.type ?? '')
    const direction = String(row.direction ?? '')
    const meta = asMeta(row.metadata)
    if (isDepositCredit(type, meta, direction)) {
      const key = fundKey(row, 'L')
      if (seenFund.has(key)) continue
      seenFund.add(key)
      fundedBu += bu
    }
    if (direction === 'debit') {
      const key = `L:${String(row.id ?? fundKey(row, 'Ls'))}`
      if (seenSpend.has(key)) continue
      seenSpend.add(key)
      spentBu += bu
    }
  }

  for (const row of (txRes.error ? [] : (txRes.data ?? [])) as Array<Record<string, unknown>>) {
    const naira = Math.abs(Number(row.amount ?? 0))
    if (!Number.isFinite(naira) || naira <= 0) continue
    const bu = buFromNaira(naira)
    const type = String(row.type ?? '')
    const meta = asMeta(row.metadata)
    if (isDepositCredit(type, meta, 'credit')) {
      const key = fundKey(row, 'T')
      if (seenFund.has(key)) continue
      seenFund.add(key)
      fundedBu += bu
      continue
    }
    if (isSpendDebit(type, meta)) {
      const key = fundKey(row, 'Ts')
      if (seenSpend.has(key) || seenSpend.has(`L:${String(row.id ?? '')}`)) continue
      seenSpend.add(key)
      spentBu += bu
    }
  }

  return { fundedBu, spentBu }
}

function qualifiesForReward(fundedBu: number, spentBu: number) {
  return fundedBu + 1e-9 >= REFERRAL_QUALIFY_BU || spentBu + 1e-9 >= REFERRAL_QUALIFY_BU
}

/** Credit referrer once the referee has funded or spent ≥ qualify threshold. */
export async function maybeSettleReferralReward(db: SupabaseClient, refereeId: string) {
  if (!refereeId) return null
  const pending = await db
    .from('bu_referrals')
    .select('id, referrer_id, referee_id, code, reward_bu, status')
    .eq('referee_id', refereeId)
    .eq('status', 'pending')
    .maybeSingle()

  if (pending.error || !pending.data?.id) return null

  const { fundedBu, spentBu } = await refereeActivityBu(db, refereeId)
  if (!qualifiesForReward(fundedBu, spentBu)) return null

  const rewardBu = Number(pending.data.reward_bu ?? REFERRAL_REWARD_BU) || REFERRAL_REWARD_BU
  const referrerId = String(pending.data.referrer_id)
  const code = String(pending.data.code ?? '')

  const claimed = await db
    .from('bu_referrals')
    .update({ status: 'paid' })
    .eq('id', pending.data.id)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle()

  if (claimed.error || !claimed.data?.id) return null

  try {
    await moveLiveWallet(db, {
      userId: referrerId,
      naira: nairaFromBu(rewardBu),
      direction: 'credit',
      type: 'referral_bonus',
      description: `Referral bonus · ${code}`,
      metadata: {
        kind: 'referral_bonus',
        referee_id: refereeId,
        code,
        bu: rewardBu,
        funded_bu: fundedBu,
        spent_bu: spentBu,
      },
    })
  } catch (error) {
    // Roll status back so a later wallet move can retry payout.
    await db.from('bu_referrals').update({ status: 'pending' }).eq('id', pending.data.id).eq('status', 'paid')
    throw error
  }

  return { id: String(claimed.data.id), reward_bu: rewardBu, code }
}

/** Attach a referral code at signup — reward stays pending until friend qualifies. */
export async function applyReferralCode(db: SupabaseClient, refereeId: string, rawCode: string) {
  const referrer = await findReferrerByCode(db, rawCode)
  if (!referrer) {
    throw new ApiError(400, 'REFERRAL_INVALID', 'That referral code was not found.')
  }
  if (referrer.userId === refereeId) {
    throw new ApiError(400, 'REFERRAL_SELF', 'You cannot use your own referral code.')
  }

  const existing = await db.from('bu_referrals').select('id').eq('referee_id', refereeId).maybeSingle()
  if (existing.data?.id) {
    throw new ApiError(409, 'REFERRAL_USED', 'A referral code is already on this account.')
  }

  const rewardBu = REFERRAL_REWARD_BU
  const inserted = await db
    .from('bu_referrals')
    .insert({
      referrer_id: referrer.userId,
      referee_id: refereeId,
      code: referrer.code,
      reward_bu: rewardBu,
      status: 'pending',
    })
    .select('id')
    .maybeSingle()

  if (inserted.error) {
    if (/duplicate|unique/i.test(inserted.error.message)) {
      throw new ApiError(409, 'REFERRAL_USED', 'A referral code is already on this account.')
    }
    throw new ApiError(500, 'REFERRAL_FAILED', inserted.error.message)
  }

  // In case they already funded before claiming the code.
  await maybeSettleReferralReward(db, refereeId).catch(() => null)

  return { code: referrer.code, reward_bu: rewardBu, status: 'pending' as const, qualify_bu: REFERRAL_QUALIFY_BU }
}

/** Re-check pending invitees for a referrer (backfill if wallet settle was missed). */
export async function settlePendingForReferrer(db: SupabaseClient, referrerId: string) {
  const pending = await db
    .from('bu_referrals')
    .select('referee_id')
    .eq('referrer_id', referrerId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(200)
  let paid = 0
  for (const row of (pending.data ?? []) as Array<Record<string, unknown>>) {
    const refereeId = String(row.referee_id ?? '')
    if (!refereeId) continue
    const result = await maybeSettleReferralReward(db, refereeId).catch(() => null)
    if (result) paid += 1
  }
  return paid
}

/**
 * Backfill any pending referral that already qualifies (missed settle after credit_wallet / old activity math).
 * Caps work per call so admin/API stays responsive.
 */
export async function settleQualifiedPendingReferrals(db: SupabaseClient, limit = 100) {
  const pending = await db
    .from('bu_referrals')
    .select('referee_id')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(Math.min(500, Math.max(1, limit)))
  let paid = 0
  const seen = new Set<string>()
  for (const row of (pending.data ?? []) as Array<Record<string, unknown>>) {
    const refereeId = String(row.referee_id ?? '')
    if (!refereeId || seen.has(refereeId)) continue
    seen.add(refereeId)
    const result = await maybeSettleReferralReward(db, refereeId).catch(() => null)
    if (result) paid += 1
  }
  return paid
}

/** Best-effort link at login / signup — never throws (account flow must not break). */
export async function tryLinkReferralQuietly(db: SupabaseClient, refereeId: string, rawCode: string | null | undefined) {
  const code = normalizeReferralCode(String(rawCode ?? ''))
  if (!refereeId || code.length < 4) return null
  try {
    return await applyReferralCode(db, refereeId, code)
  } catch (error) {
    const message = error instanceof ApiError ? error.code : 'REFERRAL_LINK_FAILED'
    // Already linked is success for the invitee flow.
    if (message === 'REFERRAL_USED') return { status: 'already' as const, code }
    console.error('tryLinkReferralQuietly', error)
    return null
  }
}
