import { buFromNaira } from '@/lib/bu-rate'
import { formatEventDateTime } from '@/lib/datetime'
import { invoiceNumberFromId, type BuInvoice, type BuInvoiceKind } from '@/lib/invoice/document'
import {
  historyBucket,
  historyLabel,
  walletDirection,
  type HistoryBucket,
  type WalletDirection,
} from '@/lib/wallet/direction'

export type ActivityTransaction = {
  id: string
  type: string
  amount: number
  date: string
  createdAt: number
  description: string
  status: 'completed' | 'pending' | 'failed' | string
  direction: WalletDirection
  bucket: HistoryBucket
  reference?: string | null
  counterparty?: string | null
  note?: string | null
  purpose?: string | null
  accountNumber?: string | null
  accountName?: string | null
  bankName?: string | null
}

function metaOf(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  return {}
}

function isUserId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.trim())
}

function partyFromMeta(meta: Record<string, unknown>, direction: WalletDirection) {
  const keys =
    direction === 'debit'
      ? ['to_name', 'recipient_name', 'counterparty', 'account_name']
      : ['from_name', 'sender_name', 'counterparty']
  for (const key of keys) {
    const value = meta[key]
    if (typeof value === 'string' && value.trim() && !isUserId(value)) return value.trim()
  }
  return null
}

function partyFromLabel(description: string) {
  const text = String(description ?? '').trim()
  const from = text.match(/^(?:received Ƀu|received bu|bu received)(?: from)?\s+(.+)$/i)
  if (from?.[1]) return from[1].trim()
  const to = text.match(/^(?:sent Ƀu|sent bu|bu transfer)(?: to)?\s+(.+)$/i)
  if (to?.[1] && !/^bu transfer$/i.test(to[1].trim())) return to[1].trim()
  if (/^tip received/i.test(text)) return null
  const tip = text.match(/^tip (?:sent to|to)\s+(.+)$/i)
  if (tip?.[1]) return tip[1].trim()
  const bank = text.match(/^sent to\s+(.+)$/i)
  if (bank?.[1]) return bank[1].replace(/\s*[·•].*$/, '').trim()
  return null
}

function stringField(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

function accountDigits(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === 'string') {
      const digits = value.replace(/\D/g, '')
      if (digits.length >= 10) return digits.slice(0, 10)
      if (digits.length > 0) return digits
    }
  }
  return null
}

export function mapWalletActivity(tx: Record<string, unknown>): ActivityTransaction {
  const type = String(tx.type ?? tx.kind ?? 'deposit')
  const meta = metaOf(tx.metadata)
  const rawDescription = String(tx.description ?? meta.description ?? tx.type ?? 'ɃU movement')
  const direction =
    tx.direction === 'credit' || tx.direction === 'debit'
      ? tx.direction
      : walletDirection({
          type,
          description: rawDescription,
          metadata: tx.metadata,
          direction: typeof tx.direction === 'string' ? tx.direction : null,
          amount: Number(tx.amount ?? 0),
        })
  const createdAt = new Date(String(tx.created_at ?? '')).getTime() || Number(tx.createdAt ?? 0) || 0
  const statusRaw = String(tx.status ?? 'completed')
  const labeled = historyLabel({ type, description: rawDescription, direction })
  const tipCredit = direction === 'credit' && (/^tip received/i.test(rawDescription) || meta.kind === 'tip')
  const chargeLine =
    meta.kind === 'charge' ||
    meta.kind === 'charge_refund' ||
    meta.leg === 'charge' ||
    /^(charge|fee)(\s+refunded)?$/i.test(rawDescription)
  const counterparty = tipCredit || chargeLine
    ? null
    : stringField(tx.counterparty) ||
      partyFromMeta(meta, direction) ||
      partyFromLabel(rawDescription) ||
      partyFromLabel(labeled)
  const bankName = stringField(tx.bankName, tx.bank_name, meta.bank_name)
  const accountName = stringField(tx.accountName, tx.account_name, meta.account_name)
  const accountNumber = accountDigits(tx.accountNumber, tx.account_number, meta.account_number)
  return {
    id: String(tx.id ?? `${createdAt}-${rawDescription}`),
    type,
    amount: Math.abs(Number(tx.amount ?? 0)),
    date: tx.created_at
      ? formatEventDateTime(String(tx.created_at))
      : createdAt
        ? formatEventDateTime(new Date(createdAt).toISOString())
        : String(tx.date ?? ''),
    createdAt,
    description: tipCredit ? 'Tip received' : meta.purpose ? rawDescription : labeled,
    status: statusRaw,
    direction,
    bucket:
      (tx.bucket as HistoryBucket | undefined) ||
      historyBucket({ type, description: rawDescription, metadata: tx.metadata }),
    reference: typeof tx.reference === 'string' ? tx.reference : null,
    counterparty,
    note:
      stringField(tx.note, meta.note, meta.remark) ||
      null,
    purpose: typeof meta.purpose === 'string' ? meta.purpose : null,
    accountNumber,
    accountName,
    bankName,
  }
}

export function activityTitle(tx: ActivityTransaction) {
  const desc = String(tx.description || '')
  if (/^(charge|fee)$/i.test(desc)) return 'Fee'
  if (/^(charge|fee) refunded$/i.test(desc)) return 'Fee refunded'
  if (tx.bucket === 'withdrawal' && !/tip|spray|sent Ƀu|received Ƀu|pos|commission/i.test(desc)) {
    return desc || (tx.counterparty ? `Sent to ${tx.counterparty}` : 'Send to bank')
  }
  if (/^tip received|^tip to |^tip sent|^event spray|^pos\b|^business pos|vendor commission|pos sale|pos payment/i.test(desc)) {
    return desc
  }
  if (tx.direction === 'credit' && /^tip received/i.test(desc)) {
    return 'Tip received'
  }
  if (tx.counterparty) {
    if (tx.direction === 'credit') {
      if (/^received Ƀu|^tip received|^event spray/i.test(desc)) return desc
      return `Received ɃU from ${tx.counterparty}`
    }
    if (/^sent Ƀu|^tip (sent )?to|^event spray/i.test(desc)) return desc
    return `Sent ɃU to ${tx.counterparty}`
  }
  return desc || 'ɃU movement'
}

function bankRecipient(tx: ActivityTransaction) {
  const bank = tx.bankName || partyFromLabel(tx.description || '') || tx.counterparty || 'bank'
  const name = tx.accountName
  if (name && bank) return `${name} · ${bank}`
  if (name) return name
  if (tx.counterparty?.includes('·')) return tx.counterparty
  return tx.counterparty || `Sent to ${bank}`
}

function invoiceKindFor(tx: ActivityTransaction): BuInvoiceKind {
  if (tx.bucket === 'withdrawal') return 'bank'
  if (/tip/i.test(`${tx.type} ${tx.description}`)) return 'tip'
  if (/spray/i.test(tx.type) && tx.direction === 'debit') return 'spray'
  return 'transfer'
}

function typeLabelFor(tx: ActivityTransaction, kind: BuInvoiceKind): string | undefined {
  if (tx.bucket === 'topup') return 'Top-up'
  if (tx.bucket === 'purchase') {
    if (/airtime|data|electricity|tv |internet|sms|gift/i.test(tx.description)) return 'Purchase'
    if (/ticket|stamp/i.test(tx.description)) return 'Ticket'
    return 'Purchase'
  }
  if (/^(charge|fee)/i.test(tx.description)) return /refund/i.test(tx.description) ? 'Fee refund' : 'Fee'
  if (kind === 'bank' || kind === 'tip' || kind === 'spray' || kind === 'transfer') return undefined
  return activityTitle(tx)
}

export function invoiceFromActivity(tx: ActivityTransaction, viewerName: string): BuInvoice {
  const credit = tx.direction === 'credit'
  const kind = invoiceKindFor(tx)
  const tipCredit = kind === 'tip' && credit
  const title = activityTitle(tx)
  const typeLabel = typeLabelFor(tx, kind)

  if (kind === 'bank') {
    return {
      number: invoiceNumberFromId(tx.reference || tx.id),
      issuedAt: new Date(tx.createdAt || Date.now()).toISOString(),
      kind: 'bank',
      fromName: viewerName || 'Ƀucks wallet',
      toName: bankRecipient(tx),
      toId: tx.accountNumber || undefined,
      amountBu: buFromNaira(tx.amount),
      amountNaira: tx.amount,
      note: tx.note || undefined,
      status: tx.status === 'completed' ? 'Paid' : tx.status === 'pending' ? 'Pending' : tx.status,
      typeLabel,
      direction: credit ? 'credit' : 'debit',
    }
  }

  return {
    number: invoiceNumberFromId(tx.reference || tx.id),
    issuedAt: new Date(tx.createdAt || Date.now()).toISOString(),
    kind,
    fromName: tipCredit ? 'Anonymous' : credit ? tx.counterparty || 'Sender' : viewerName || 'You',
    toName: credit
      ? viewerName || 'You'
      : kind === 'transfer' && tx.bucket !== 'bu_transfer'
        ? title
        : tx.counterparty || title,
    amountBu: buFromNaira(tx.amount),
    amountNaira: tx.amount,
    note: tx.note || undefined,
    status: tx.status === 'completed' ? 'Paid' : tx.status === 'pending' ? 'Pending' : tx.status,
    typeLabel,
    direction: credit ? 'credit' : 'debit',
  }
}
