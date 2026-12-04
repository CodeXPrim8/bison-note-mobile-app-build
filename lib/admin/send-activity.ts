import type { SupabaseClient } from '@supabase/supabase-js'
import { buFromNaira } from '@/lib/bu-rate'
import { displayNameFromUser } from '@/lib/admin/platform'
import { historyBucket, walletDirection } from '@/lib/wallet/direction'
import { startOfDayWAT } from '@/lib/wallet/free-quota'

export type SendActivityWindow = 1 | 7 | 14 | 30 | 90

export type SenderActivityRow = {
  user_id: string
  name: string
  phone: string | null
  email: string | null
  /** Peer ɃU sends + bank sends in the selected window. */
  send_count: number
  peer_count: number
  bank_count: number
  /** Peer ɃU transfer volume in window. */
  peer_bu: number
  peer_naira: number
  /** Send-to-bank / withdrawal volume in window. */
  bank_bu: number
  bank_naira: number
  /** peer + bank in window. */
  total_bu: number
  total_naira: number
  /** Outbound volume since midnight Africa/Lagos. */
  today_bu: number
  today_naira: number
  active_days: number
  last_sent_at: string | null
}

type LedgerLike = {
  id?: string
  user_id?: string
  type?: string | null
  naira?: number | null
  amount?: number | null
  direction?: string | null
  description?: string | null
  created_at?: string | null
  reference?: string | null
  metadata?: unknown
}

type MoveKind = 'peer' | 'bank'

function asMeta(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  return {}
}

function dayKey(iso: string) {
  return iso.slice(0, 10)
}

function faceNaira(row: LedgerLike) {
  const meta = asMeta(row.metadata)
  // Prefer explicit face / bank amount when present (charge legs are filtered out separately).
  const fromMeta = Number(meta.bank_naira ?? meta.face_naira ?? meta.naira ?? meta.amount_naira)
  if (Number.isFinite(fromMeta) && fromMeta > 0) return fromMeta
  const raw = Number(row.naira ?? row.amount ?? 0)
  return Number.isFinite(raw) && raw > 0 ? Math.abs(raw) : 0
}

function faceBu(row: LedgerLike, naira: number) {
  const meta = asMeta(row.metadata)
  const fromMeta = Number(meta.bu ?? meta.amount_bu)
  if (Number.isFinite(fromMeta) && fromMeta > 0) return fromMeta
  return buFromNaira(naira)
}

function dedupeKey(row: LedgerLike) {
  const meta = asMeta(row.metadata)
  const move = String(meta.move_id ?? row.reference ?? '').trim()
  if (move) return `move:${move}:${row.user_id ?? ''}`
  return `row:${row.id ?? `${row.user_id}-${row.created_at}-${row.naira ?? row.amount}`}`
}

/** Classify outbound money the engagement board should count (face amount only — not fee/stamp legs). */
export function classifyOutboundMove(row: LedgerLike): MoveKind | null {
  const direction = walletDirection({
    type: row.type,
    description: row.description,
    metadata: row.metadata,
    direction: row.direction,
    amount: row.naira ?? row.amount,
  })
  if (direction !== 'debit') return null

  const meta = asMeta(row.metadata)
  const kind = String(meta.kind ?? meta.requested_type ?? '').toLowerCase()
  const leg = String(meta.leg ?? '').toLowerCase()
  const type = String(row.type ?? '').toLowerCase()
  const desc = String(row.description ?? '').toLowerCase()

  // Fee / stamp charge legs are not send volume.
  if (leg === 'charge' || kind === 'charge' || kind === 'fee' || kind === 'stamp') return null
  if (/^(stamp|fee|stamp \+ fee|paystack fee|bucks fee)$/i.test(desc.trim())) return null

  if (kind === 'pos_sale' || kind === 'business_pos_terminal') return null
  if (type === 'pos_sale' || type === 'vendor_commission') return null

  const bucket = historyBucket(row)

  if (bucket === 'withdrawal' || kind === 'bank_send' || kind === 'withdrawal') return 'bank'
  if (bucket === 'bu_transfer') return 'peer'
  return null
}

/** @deprecated Prefer classifyOutboundMove — kept for older imports. */
export function isPeerSendDebit(row: LedgerLike) {
  return classifyOutboundMove(row) === 'peer'
}

type Acc = {
  peer_count: number
  bank_count: number
  peer_bu: number
  peer_naira: number
  bank_bu: number
  bank_naira: number
  today_bu: number
  today_naira: number
  days: Set<string>
  last_sent_at: string | null
}

function bump(map: Map<string, Acc>, row: LedgerLike, todayStartIso: string) {
  const userId = String(row.user_id ?? '').trim()
  const move = classifyOutboundMove(row)
  if (!userId || !move) return

  const created = String(row.created_at ?? '')
  const naira = faceNaira(row)
  const bu = faceBu(row, naira)
  if (!(naira > 0) && !(bu > 0)) return

  const current = map.get(userId) ?? {
    peer_count: 0,
    bank_count: 0,
    peer_bu: 0,
    peer_naira: 0,
    bank_bu: 0,
    bank_naira: 0,
    today_bu: 0,
    today_naira: 0,
    days: new Set<string>(),
    last_sent_at: null,
  }

  if (move === 'peer') {
    current.peer_count += 1
    current.peer_bu += bu
    current.peer_naira += naira
  } else {
    current.bank_count += 1
    current.bank_bu += bu
    current.bank_naira += naira
  }

  if (created && created >= todayStartIso) {
    current.today_bu += bu
    current.today_naira += naira
  }

  if (created) {
    current.days.add(dayKey(created))
    if (!current.last_sent_at || created > current.last_sent_at) current.last_sent_at = created
  }
  map.set(userId, current)
}

function money(value: number) {
  return Math.round(value * 100) / 100
}

export async function listTopSenders(
  db: SupabaseClient,
  options: { days: SendActivityWindow; limit: number },
): Promise<{
  senders: SenderActivityRow[]
  scanned: number
  matched: number
  window_days: SendActivityWindow
  totals: {
    peer_naira: number
    bank_naira: number
    total_naira: number
    today_naira: number
  }
}> {
  const todayStart = startOfDayWAT()
  const todayStartIso = todayStart.toISOString()
  // "Today" = since midnight Africa/Lagos. Other windows = rolling calendar days.
  const sinceIso =
    options.days === 1
      ? todayStartIso
      : (() => {
          const since = new Date()
          since.setDate(since.getDate() - options.days)
          return since.toISOString()
        })()

  const [ledgerRes, txRes, usersRes] = await Promise.all([
    db
      .from('bu_wallet_ledger')
      .select('id, user_id, type, naira, direction, created_at, reference, metadata, description')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(12000),
    db
      .from('bu_transactions')
      .select('id, user_id, type, amount, status, created_at, metadata, description')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(12000),
    db.from('users').select('id, email, phone_number, first_name, last_name, account_name').limit(12000),
  ])

  const ledger = (ledgerRes.error ? [] : (ledgerRes.data ?? [])) as LedgerLike[]
  const txs = (txRes.error ? [] : (txRes.data ?? [])) as LedgerLike[]
  const users = (usersRes.error ? [] : (usersRes.data ?? [])) as Array<Record<string, unknown>>
  const byId = new Map(users.map((row) => [String(row.id), row]))

  const seen = new Set<string>()
  const byUser = new Map<string, Acc>()

  for (const row of ledger) {
    const key = dedupeKey(row)
    if (seen.has(key)) continue
    seen.add(key)
    bump(byUser, row, todayStartIso)
  }

  for (const row of txs) {
    const shaped: LedgerLike = {
      ...row,
      naira: row.amount,
      direction: walletDirection({
        type: row.type,
        description: row.description,
        metadata: row.metadata,
        amount: row.amount,
      }),
    }
    const key = dedupeKey(shaped)
    if (seen.has(key)) continue
    seen.add(key)
    bump(byUser, shaped, todayStartIso)
  }

  const matched = Array.from(byUser.values()).reduce((sum, acc) => sum + acc.peer_count + acc.bank_count, 0)

  const allSenders = Array.from(byUser.entries()).map(([user_id, acc]) => {
    const profile = byId.get(user_id) ?? {}
    const total_bu = money(acc.peer_bu + acc.bank_bu)
    const total_naira = money(acc.peer_naira + acc.bank_naira)
    return {
      user_id,
      name: displayNameFromUser(profile),
      phone:
        profile.phone_number == null && profile.phone == null
          ? null
          : String(profile.phone_number ?? profile.phone ?? '') || null,
      email: profile.email == null ? null : String(profile.email) || null,
      send_count: acc.peer_count + acc.bank_count,
      peer_count: acc.peer_count,
      bank_count: acc.bank_count,
      peer_bu: money(acc.peer_bu),
      peer_naira: money(acc.peer_naira),
      bank_bu: money(acc.bank_bu),
      bank_naira: money(acc.bank_naira),
      total_bu,
      total_naira,
      today_bu: money(acc.today_bu),
      today_naira: money(acc.today_naira),
      active_days: acc.days.size,
      last_sent_at: acc.last_sent_at,
    } satisfies SenderActivityRow
  })

  // Summary cards = every matched sender in the window (not only the ranked page).
  const totals = allSenders.reduce(
    (acc, row) => {
      acc.peer_naira += row.peer_naira
      acc.bank_naira += row.bank_naira
      acc.total_naira += row.total_naira
      acc.today_naira += row.today_naira
      return acc
    },
    { peer_naira: 0, bank_naira: 0, total_naira: 0, today_naira: 0 },
  )

  const senders = allSenders
    .sort((a, b) => {
      if (b.total_naira !== a.total_naira) return b.total_naira - a.total_naira
      if (b.send_count !== a.send_count) return b.send_count - a.send_count
      return b.active_days - a.active_days
    })
    .slice(0, options.limit)

  return {
    senders,
    scanned: seen.size,
    matched,
    window_days: options.days,
    totals: {
      peer_naira: money(totals.peer_naira),
      bank_naira: money(totals.bank_naira),
      total_naira: money(totals.total_naira),
      today_naira: money(totals.today_naira),
    },
  }
}
