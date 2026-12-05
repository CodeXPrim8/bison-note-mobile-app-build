import { createDataClient } from '@/lib/supabase/data'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { listSaleCredits } from '@/lib/account/roles'
import { historyBucket, historyLabel, walletDirection, type HistoryBucket, type WalletDirection } from '@/lib/wallet/direction'

export const SALE_WALLET_SQL_HINT =
  'Run supabase/migrations/0020_sale_wallet_history.sql in the live ɃU Supabase SQL editor, then try again.'

export type WalletHistoryItem = {
  id: string
  type: string
  amount: number
  description: string
  created_at: string
  status: string
  reference: string | null
  direction: WalletDirection
  bucket: HistoryBucket
  counterparty?: string | null
  counterpartyUserId?: string | null
  note?: string | null
  accountNumber?: string | null
  accountName?: string | null
  bankName?: string | null
}

export function timeMs(value: unknown): number {
  if (value instanceof Date) {
    const t = value.getTime()
    return Number.isFinite(t) ? t : 0
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const t = new Date(value).getTime()
    return Number.isFinite(t) ? t : 0
  }
  return 0
}

export function sortNewestFirst<T extends { created_at?: unknown; id?: unknown }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const byTime = timeMs(b.created_at) - timeMs(a.created_at)
    if (byTime !== 0) return byTime
    return String(b.id ?? '').localeCompare(String(a.id ?? ''))
  })
}

function asRows(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) return raw as Array<Record<string, unknown>>
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown
      return Array.isArray(parsed) ? (parsed as Array<Record<string, unknown>>) : []
    } catch {
      return []
    }
  }
  return []
}

function kindOf(row: Record<string, unknown>) {
  return String(row.kind ?? row.type ?? '')
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function looksLikeUserId(value: string) {
  return UUID_RE.test(value.trim())
}

function firstName(...values: unknown[]) {
  for (const value of values) {
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (!trimmed || looksLikeUserId(trimmed)) continue
    return trimmed
  }
  return null
}

function firstUserId(...values: unknown[]) {
  for (const value of values) {
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (looksLikeUserId(trimmed)) return trimmed
  }
  return null
}

function isAnonymousTip(meta: Record<string, unknown>, description?: string | null) {
  if (meta.kind === 'tip' || meta.anonymous === true) return true
  return /^tip(\b| )/i.test(String(description ?? ''))
}

function partyOf(meta: Record<string, unknown>, direction: WalletDirection, description?: string | null) {
  if (
    meta.kind === 'charge' ||
    meta.kind === 'charge_refund' ||
    meta.leg === 'charge' ||
    /^(charge|fee)(\s+refunded)?$/i.test(String(description ?? ''))
  ) {
    return null
  }
  if (direction === 'credit' && isAnonymousTip(meta, description)) return null
  if (direction === 'debit') {
    return firstName(meta.to_name, meta.recipient_name, meta.counterparty, meta.to)
  }
  return firstName(meta.from_name, meta.sender_name, meta.counterparty, meta.from)
}

function partyUserIdOf(meta: Record<string, unknown>, direction: WalletDirection, description?: string | null) {
  if (direction === 'credit' && isAnonymousTip(meta, description)) return null
  if (direction === 'debit') {
    return firstUserId(meta.to, meta.counterparty_user_id, meta.recipient_id)
  }
  return firstUserId(meta.from, meta.counterparty_user_id, meta.sender_id)
}

function userDisplayName(row: Record<string, unknown> | null | undefined) {
  if (!row) return null
  const name = [row.first_name, row.last_name]
    .filter((part) => typeof part === 'string' && part.trim())
    .join(' ')
    .trim()
  if (name) return name
  if (typeof row.account_name === 'string' && row.account_name.trim()) return row.account_name.trim()
  if (typeof row.phone_number === 'string' && row.phone_number.trim()) return row.phone_number.trim()
  return null
}

async function enrichCounterparties(
  db: { from: (table: string) => any },
  items: WalletHistoryItem[],
) {
  const missingIds = Array.from(
    new Set(
      items
        .filter(
          (item) =>
            item.bucket === 'bu_transfer' &&
            !item.counterparty &&
            item.counterpartyUserId &&
            !(item.direction === 'credit' && /^tip received/i.test(String(item.description ?? ''))),
        )
        .map((item) => String(item.counterpartyUserId)),
    ),
  )
  if (!missingIds.length) return items

  const { data, error } = await db
    .from('users')
    .select('id, first_name, last_name, account_name, phone_number')
    .in('id', missingIds)
  if (error || !data?.length) return items

  const byId = new Map<string, string>()
  for (const row of data as Array<Record<string, unknown>>) {
    const id = String(row.id ?? '')
    const label = userDisplayName(row)
    if (id && label) byId.set(id, label)
  }
  if (!byId.size) return items

  return items.map((item) => {
    if (item.counterparty || !item.counterpartyUserId) return item
    const label = byId.get(item.counterpartyUserId)
    if (!label) return item
    return { ...item, counterparty: label }
  })
}

function partyFromDescription(description: string, direction: WalletDirection) {
  const text = String(description ?? '').trim()
  if (!text) return null
  // Tips must stay anonymous for the person who received them.
  if (direction === 'credit' && /^tip received/i.test(text)) return null
  const received = text.match(/^(?:received Ƀu|received bu|bu received)(?: from)?\s+(.+)$/i)
  if (received?.[1]) return received[1].trim()
  const sent = text.match(/^(?:sent Ƀu|sent bu|bu transfer)(?: to)?\s+(.+)$/i)
  if (sent?.[1] && !/^bu transfer$/i.test(sent[1].trim())) return sent[1].trim()
  const tip = text.match(/^tip (?:sent to|to)\s+(.+)$/i)
  if (tip?.[1]) return tip[1].trim()
  if (direction === 'credit') {
    if (/^tip\b/i.test(text)) return null
    const from = text.match(/\bfrom\s+(.+)$/i)
    if (from?.[1]) return from[1].trim()
  }
  return null
}

function noteOf(meta: Record<string, unknown>) {
  for (const key of ['note', 'remark'] as const) {
    const value = meta[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function rowMeta(row: Record<string, unknown>): Record<string, unknown> {
  const value = row.metadata
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  return {}
}

function saleDescription(row: Record<string, unknown>) {
  const kind = kindOf(row)
  const meta = rowMeta(row)
  if (typeof meta.description === 'string' && meta.description.trim()) return meta.description.trim()
  if (typeof row.description === 'string' && row.description.trim()) return String(row.description).trim()
  const metaKind = String(meta.kind ?? '').toLowerCase()
  if (kind === 'wallet_debit') {
    if (meta.kind === 'bank_send') {
      const bank = typeof meta.bank_name === 'string' && meta.bank_name.trim() ? meta.bank_name.trim() : 'bank'
      const remark =
        typeof meta.remark === 'string' && meta.remark.trim()
          ? meta.remark.trim()
          : typeof meta.note === 'string' && meta.note.trim()
            ? meta.note.trim()
            : ''
      return remark ? `Sent to ${bank} · ${remark}` : `Sent to ${bank}`
    }
    if (metaKind === 'tip') {
      return typeof meta.to_name === 'string' && meta.to_name ? `Tip to ${meta.to_name}` : 'Tip'
    }
    if (metaKind === 'spray' || meta.event_id) {
      return typeof meta.to_name === 'string' && meta.to_name
        ? `Event spray to ${meta.to_name}`
        : 'Event spray'
    }
    return typeof meta.to_name === 'string' && meta.to_name ? `Sent ɃU to ${meta.to_name}` : 'Sent ɃU'
  }
  if (kind === 'wallet_credit') {
    if (metaKind === 'tip' || meta.anonymous === true) return 'Tip received'
    if (metaKind === 'spray' || meta.event_id) {
      return typeof meta.from_name === 'string' && meta.from_name
        ? `Event spray from ${meta.from_name}`
        : 'Event spray received'
    }
    return typeof meta.from_name === 'string' && meta.from_name
      ? `Received ɃU from ${meta.from_name}`
      : 'Received ɃU'
  }
  if (kind === 'affiliate_commission') return 'Affiliate commission'
  if (kind === 'organiser_sale') return 'Ticket sale'
  return 'Ticket sale'
}

function saleType(row: Record<string, unknown>) {
  const kind = kindOf(row)
  if (kind === 'wallet_debit') return 'spray'
  if (kind === 'wallet_credit') return 'spray_credit'
  if (kind === 'affiliate_commission' || kind === 'organiser_sale') return 'deposit'
  return kind || 'deposit'
}

function saleForcedDirection(row: Record<string, unknown>): WalletDirection | undefined {
  const kind = kindOf(row)
  if (kind === 'wallet_debit') return 'debit'
  if (kind === 'wallet_credit' || kind === 'organiser_sale' || kind === 'affiliate_commission') return 'credit'
  return undefined
}

function bankFieldsOf(meta: Record<string, unknown>, row?: Record<string, unknown>) {
  const bankName =
    (typeof row?.bank_name === 'string' && row.bank_name.trim()) ||
    (typeof meta.bank_name === 'string' && meta.bank_name.trim()) ||
    null
  const accountName =
    (typeof row?.account_name === 'string' && row.account_name.trim()) ||
    (typeof meta.account_name === 'string' && meta.account_name.trim()) ||
    null
  const rawAccount =
    (typeof row?.account_number === 'string' && row.account_number) ||
    (typeof meta.account_number === 'string' && meta.account_number) ||
    ''
  const accountNumber = rawAccount.replace(/\D/g, '') || null
  return { bankName, accountName, accountNumber }
}

function fromSale(row: Record<string, unknown>): WalletHistoryItem {
  const meta = rowMeta(row)
  const reference =
    typeof row.reference === 'string'
      ? row.reference
      : typeof row.paystack_reference === 'string'
        ? row.paystack_reference
        : typeof meta.move_id === 'string'
          ? String(meta.move_id)
          : null
  const type = saleType(row)
  const rawDescription = saleDescription(row)
  const direction = walletDirection({
    type,
    description: rawDescription,
    metadata: row.metadata,
    direction: saleForcedDirection(row),
  })
  const description = historyLabel({ type, description: rawDescription, direction })
  const bank = bankFieldsOf(meta, row)
  return {
    id: String(row.id ?? `${reference ?? 'sale'}-${kindOf(row)}`),
    type,
    amount: Math.abs(Number(row.amount ?? row.naira ?? 0)),
    description,
    created_at: String(row.created_at ?? ''),
    status: 'completed',
    reference: typeof meta.move_id === 'string' ? String(meta.move_id) : reference,
    direction,
    bucket: historyBucket({ type, description: rawDescription, metadata: row.metadata }),
    counterparty: partyOf(meta, direction, rawDescription) || partyFromDescription(rawDescription, direction),
    counterpartyUserId: partyUserIdOf(meta, direction, rawDescription),
    note: noteOf(meta),
    ...bank,
  }
}

function fromTx(row: Record<string, unknown>): WalletHistoryItem {
  const meta = rowMeta(row)
  const reference =
    typeof row.paystack_reference === 'string'
      ? row.paystack_reference
      : typeof row.reference === 'string'
        ? row.reference
        : typeof meta.move_id === 'string'
          ? String(meta.move_id)
          : null
  const type = String(row.type ?? 'deposit')
  const rawDescription = String(row.description ?? meta.description ?? row.type ?? 'ɃU movement')
  const direction = walletDirection({
    type,
    description: rawDescription,
    metadata: row.metadata,
    direction: typeof row.direction === 'string' ? row.direction : null,
    amount: Number(row.amount ?? 0),
  })
  const description = historyLabel({ type, description: rawDescription, direction })
  return {
    id: String(row.id ?? ''),
    type,
    amount: Math.abs(Number(row.amount ?? 0)),
    description,
    created_at: String(row.created_at ?? ''),
    status: String(row.status ?? 'completed'),
    reference: typeof meta.move_id === 'string' ? String(meta.move_id) : reference,
    direction,
    bucket: historyBucket({ type, description: rawDescription, metadata: row.metadata }),
    counterparty: partyOf(meta, direction, rawDescription) || partyFromDescription(rawDescription, direction),
    counterpartyUserId:
      partyUserIdOf(meta, direction, rawDescription) ||
      (isAnonymousTip(meta, rawDescription) && direction === 'credit'
        ? null
        : firstUserId(row.counterparty_user_id, meta.counterparty_user_id)),
    note: noteOf(meta),
    ...bankFieldsOf(meta, row),
  }
}

function fromLedger(row: Record<string, unknown>): WalletHistoryItem {
  const rawDescription = String(row.description ?? 'ɃU movement')
  const meta = rowMeta(row)
  const type = String(row.type ?? '')
  const direction = walletDirection({
    type: type || null,
    description: rawDescription,
    metadata: meta,
    direction: typeof row.direction === 'string' ? row.direction : null,
    amount: Number(row.naira ?? row.amount ?? 0),
  })
  const resolvedType = type || (direction === 'debit' ? 'spray' : 'spray_credit')
  const reference =
    typeof meta.move_id === 'string'
      ? String(meta.move_id)
      : typeof row.reference === 'string'
        ? row.reference
        : null
  return {
    id: String(row.id ?? ''),
    type: resolvedType,
    amount: Math.abs(Number(row.naira ?? row.amount ?? 0)),
    description: historyLabel({ type: resolvedType, description: rawDescription, direction }),
    created_at: String(row.created_at ?? ''),
    status: 'completed',
    reference,
    direction,
    bucket: historyBucket({ type: resolvedType, description: rawDescription, metadata: meta }),
    counterparty: partyOf(meta, direction, rawDescription) || partyFromDescription(rawDescription, direction),
    counterpartyUserId: partyUserIdOf(meta, direction, rawDescription),
    note: noteOf(meta),
    ...bankFieldsOf(meta, row),
  }
}

function fromWithdrawal(row: Record<string, unknown>): WalletHistoryItem {
  const bank = String(row.bank_name ?? 'bank').trim() || 'bank'
  const accountName = String(row.account_name ?? '').trim() || null
  const accountNumber = String(row.account_number ?? '').replace(/\D/g, '') || null
  const remark = String(row.remark ?? row.note ?? '').trim() || null
  const statusRaw = String(row.status ?? 'completed')
  const description = remark ? `Sent to ${bank} · ${remark}` : `Sent to ${bank}`
  const status =
    statusRaw === 'paid' || statusRaw === 'completed'
      ? 'completed'
      : statusRaw === 'pending' || statusRaw === 'approved'
        ? 'pending'
        : statusRaw
  return {
    id: String(row.id ?? ''),
    type: 'withdrawal',
    amount: Math.abs(Number(row.naira ?? row.bu ?? 0)),
    description,
    created_at: String(row.created_at ?? row.reviewed_at ?? ''),
    status,
    reference: `wd:${String(row.id ?? row.paystack_reference ?? '')}`,
    direction: 'debit',
    bucket: 'withdrawal',
    counterparty: accountName ? `${accountName} · ${bank}` : bank,
    note: remark,
    accountNumber,
    accountName,
    bankName: bank,
  }
}

function normDesc(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** "Sent to GTBank · Cake" and "Sent to GTBank" are the same bank send. */
function bankSendCore(description: string) {
  const text = description.trim()
  if (!/^sent to\s+/i.test(text)) return null
  return normDesc(text.replace(/\s*[·•].*$/, ''))
}

function isWithdrawalEcho(item: WalletHistoryItem) {
  return item.reference?.startsWith('wd:') ?? false
}

/** Same movement written to the ledger, the transactions table, and sale credits. */
function sameBurst(a: WalletHistoryItem, b: WalletHistoryItem) {
  if (a.direction !== b.direction) return false
  if (Math.abs(a.amount - b.amount) > 0.05) return false
  if (normDesc(a.description) !== normDesc(b.description)) return false
  return Math.abs(timeMs(a.created_at) - timeMs(b.created_at)) < 12 * 1000
}

/** Bank send listed twice — once plain, once with a remark. */
function sameBankSend(a: WalletHistoryItem, b: WalletHistoryItem) {
  if (a.direction !== 'debit' || b.direction !== 'debit') return false
  const coreA = bankSendCore(a.description)
  const coreB = bankSendCore(b.description)
  if (!coreA || !coreB || coreA !== coreB) return false
  if (Math.abs(a.amount - b.amount) > 0.05) return false
  return Math.abs(timeMs(a.created_at) - timeMs(b.created_at)) < 3 * 60 * 1000
}

/** The payout row repeats the wallet debit, sometimes at the face amount and sometimes with the charge added. */
function bankEcho(echo: WalletHistoryItem, real: WalletHistoryItem) {
  if (!isWithdrawalEcho(echo) || isWithdrawalEcho(real)) return false
  if (echo.direction !== 'debit' || real.direction !== 'debit') return false
  const coreEcho = bankSendCore(echo.description)
  const coreReal = bankSendCore(real.description)
  if (!coreEcho || !coreReal || coreEcho !== coreReal) return false
  if (Math.abs(echo.amount - real.amount) > 0.05) return false
  return Math.abs(timeMs(echo.created_at) - timeMs(real.created_at)) < 3 * 60 * 1000
}

function preferHistoryItem(a: WalletHistoryItem, b: WalletHistoryItem) {
  if (isWithdrawalEcho(a) !== isWithdrawalEcho(b)) return isWithdrawalEcho(a) ? b : a
  const aHasRemark = /[·•]/.test(a.description)
  const bHasRemark = /[·•]/.test(b.description)
  if (aHasRemark !== bHasRemark) return aHasRemark ? a : b
  if (Boolean(a.note) !== Boolean(b.note)) return a.note ? a : b
  return a
}

function isDuplicateHistory(a: WalletHistoryItem, b: WalletHistoryItem) {
  return sameBurst(a, b) || sameBankSend(a, b) || bankEcho(a, b) || bankEcho(b, a)
}

function mergeHistory(items: WalletHistoryItem[]) {
  const seen = new Set<string>()
  const out: WalletHistoryItem[] = []
  const sorted = [...items].sort((a, b) => {
    const byTime = timeMs(b.created_at) - timeMs(a.created_at)
    if (byTime !== 0) return byTime
    return String(b.id).localeCompare(String(a.id))
  })
  for (const item of sorted) {
    const dupAt = out.findIndex((existing) => isDuplicateHistory(existing, item))
    if (dupAt >= 0) {
      out[dupAt] = preferHistoryItem(out[dupAt], item)
      const kept = out[dupAt]
      const keptKey = kept.reference
        ? `${kept.reference}|${kept.direction}|${kept.amount.toFixed(2)}`
        : ''
      if (keptKey) seen.add(keptKey)
      continue
    }
    const key = item.reference
      ? `${item.reference}|${item.direction}|${item.amount.toFixed(2)}`
      : ''
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    out.push(item)
  }
  return out
}

function fromPayment(row: Record<string, unknown>): WalletHistoryItem | null {
  const status = String(row.status ?? '').toLowerCase()
  if (!['success', 'settled', 'paid', 'completed'].includes(status)) return null
  const kind = String(row.kind ?? row.type ?? '').toLowerCase()
  if (kind !== 'deposit' && kind !== 'topup') return null
  const meta =
    row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {}
  const amount = Math.abs(Number(meta.credit_naira ?? meta.bu ?? row.amount ?? 0))
  if (!amount) return null
  const description = 'Wallet top-up'
  return {
    id: String(row.id ?? row.reference ?? ''),
    type: 'deposit',
    amount,
    description,
    created_at: String(row.fulfilled_at ?? row.created_at ?? ''),
    status: 'completed',
    reference: typeof row.reference === 'string' ? row.reference : null,
    direction: 'credit',
    bucket: 'topup',
  }
}

function fromRpcRow(row: Record<string, unknown>): WalletHistoryItem {
  const type = String(row.type ?? 'deposit')
  const meta = rowMeta(row)
  const rawDescription = String(row.description ?? meta.description ?? type)
  const direction =
    row.direction === 'credit' || row.direction === 'debit'
      ? row.direction
      : walletDirection({
          type,
          description: rawDescription,
          metadata: row.metadata,
          amount: Number(row.amount ?? row.naira ?? 0),
        })
  const source = String(row.source ?? '')
  const reference =
    source === 'withdrawal'
      ? `wd:${String(row.id ?? row.reference ?? '')}`
      : typeof row.reference === 'string' && row.reference
        ? row.reference
        : null
  const anonymousTipCredit = direction === 'credit' && isAnonymousTip(meta, rawDescription)
  const counterparty = anonymousTipCredit
    ? null
    : firstName(row.counterparty) ||
      partyOf(meta, direction, rawDescription) ||
      partyFromDescription(rawDescription, direction)
  return {
    id: String(row.id ?? reference ?? `${rawDescription}-${row.created_at}`),
    type,
    amount: Math.abs(Number(row.amount ?? row.naira ?? 0)),
    description: historyLabel({ type, description: rawDescription, direction }),
    created_at: String(row.created_at ?? ''),
    status: String(row.status ?? 'completed'),
    reference,
    direction,
    bucket: historyBucket({ type, description: rawDescription, metadata: row.metadata }),
    counterparty,
    counterpartyUserId: anonymousTipCredit
      ? null
      : partyUserIdOf(meta, direction, rawDescription) ||
        firstUserId(row.counterparty_user_id, meta.counterparty_user_id),
    note: noteOf(meta),
    ...bankFieldsOf(meta, row),
  }
}

export async function listWalletHistory(
  userId: string,
  limit = 200,
  opts?: { full?: boolean },
): Promise<WalletHistoryItem[]> {
  if (!userId) return []
  const db = tryCreateAdminClient() ?? createDataClient()
  const full = Boolean(opts?.full)

  const rpc = await db.rpc('bu_list_user_wallet_history', { p_user_id: userId, p_limit: limit })
  const rpcRows = !rpc.error ? asRows(rpc.data).map(fromRpcRow) : []

  // Always merge ledger + tx + sales so tips, sprays, event sprays, and POS never hide
  // behind a partial RPC response. `full` also pulls sale-credit RPC fallbacks.
  const [saleTable, txs, ledger, withdrawals, pays] = await Promise.all([
    db.from('bu_sale_credits').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit),
    db.from('bu_transactions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit),
    db.from('bu_wallet_ledger').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit),
    db.from('bu_withdrawals').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit),
    db.from('payments').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit),
  ])

  let sales = !saleTable.error ? ((saleTable.data ?? []) as Array<Record<string, unknown>>).map(fromSale) : []
  if ((!sales.length && full) || (full && sales.length < Math.min(10, limit))) {
    const saleRpc = await db.rpc('bu_list_wallet_history', { p_user_id: userId, p_limit: limit })
    const fromRpcSales = !saleRpc.error ? asRows(saleRpc.data).map(fromSale) : []
    if (fromRpcSales.length) sales = mergeHistory([...sales, ...fromRpcSales])
    if (!sales.length) {
      sales = (await listSaleCredits(userId, limit)).map(fromSale)
    }
  }

  const extra = txs.error ? [] : ((txs.data ?? []) as Array<Record<string, unknown>>).map(fromTx)
  const ledgers = ledger.error ? [] : ((ledger.data ?? []) as Array<Record<string, unknown>>).map(fromLedger)
  const withdrawn = withdrawals.error
    ? []
    : ((withdrawals.data ?? []) as Array<Record<string, unknown>>).map(fromWithdrawal)
  const funded = pays.error
    ? []
    : ((pays.data ?? []) as Array<Record<string, unknown>>)
        .map(fromPayment)
        .filter((row): row is WalletHistoryItem => Boolean(row))

  const merged = mergeHistory([...rpcRows, ...sales, ...extra, ...ledgers, ...withdrawn, ...funded]).slice(
    0,
    limit,
  )
  return enrichCounterparties(db, merged)
}
