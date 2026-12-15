import { resolveNuban } from '@/lib/payments/paystack'
import { NGN_BANKS, displayBankName, offlineNgnBanks } from '@/lib/payments/ngn-banks'

export type DetectedBank = {
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
}

export type DetectBankResult = {
  matches: DetectedBank[]
}

/** Popular send targets first — same idea as OPay probing frequent banks. */
const PROBE_PRIORITY = [
  '999992',
  '999991',
  '50515',
  '50211',
  '110028',
  '51318',
  '058',
  '057',
  '033',
  '011',
  '044',
  '070',
  '214',
  '035',
  '232',
  '076',
  '221',
  '050',
  '032',
  '101',
  '082',
  '103',
  '301',
  '102',
  '100',
  '105',
  '107',
  '104',
  '302',
  '303',
  '565',
  '50126',
  '566',
  '51310',
  '120004',
  '120003',
  '120002',
  '120001',
  '125',
  '51269',
  '50200',
  '51113',
  '110001',
  '100039',
  '100022',
  '100002',
  '305',
  '100004',
  '100033',
]

/**
 * Phone-number / wallet rails often share the same 10 digits across apps.
 * Always probe this whole set and return every hit so the user can pick.
 */
const PHONE_WALLET_CODES = new Set([
  '999992',
  '999991',
  '50515',
  '50211',
  '110028',
  '51318',
  '565',
  '50126',
  '566',
  '51310',
  '125',
  '100022',
  '100002',
  '110001',
  '120004',
  '120003',
  '120002',
  '120001',
  '305',
  '100004',
  '100033',
  '51269',
  '50200',
  '51113',
  '50304',
])

/** Only successful detects are cached — never cache misses. */
const DETECT_CACHE_TTL_MS = 10 * 60_000
const detectCache = new Map<string, { at: number; value: DetectBankResult }>()

/**
 * CBN NUBAN check-digit test (priority hint only — never the sole gate).
 * 3-digit DMB codes: weights on (bankCode + first 9 account digits).
 * Longer codes: last-3 and full 6-digit NIP/MFB variants (not first-3 — that caused false hits).
 */
export function isValidNubanForBank(accountNumber: string, bankCode: string): boolean {
  const account = accountNumber.replace(/\D/g, '')
  if (!/^\d{10}$/.test(account)) return false
  const code = bankCode.replace(/\D/g, '')
  if (!code) return false

  const variants: string[] = []
  if (code.length === 3) {
    variants.push(code)
  } else if (code.length >= 6) {
    variants.push(code.slice(-6), code.slice(-3))
  } else if (code.length > 3) {
    variants.push(code.padStart(6, '0').slice(-6), code.slice(-3))
  }

  for (const variant of [...new Set(variants)]) {
    if (variant.length === 3 && checkDigitMatches(variant + account.slice(0, 9), account[9]!)) return true
    if (variant.length === 6 && checkDigitMatches(variant + account.slice(0, 9), account[9]!)) return true
  }
  return false
}

function checkDigitMatches(serial: string, expected: string) {
  if (!/^\d{12}$/.test(serial) && !/^\d{15}$/.test(serial)) return false
  const weights =
    serial.length === 12
      ? [3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7, 3]
      : [3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7, 3, 3, 7, 3]
  let sum = 0
  for (let i = 0; i < serial.length; i++) {
    sum += Number(serial[i]) * (weights[i] ?? 3)
  }
  const check = (10 - (sum % 10)) % 10
  return String(check) === expected
}

function priorityRank(code: string, checksumHit: boolean) {
  const idx = PROBE_PRIORITY.indexOf(code)
  const base = idx === -1 ? PROBE_PRIORITY.length + 50 : idx
  return checksumHit ? base - 1000 : base
}

/** Drop any cached entry (including legacy miss entries from older builds). */
export function clearNubanDetectCache(accountNumber?: string) {
  if (!accountNumber) {
    detectCache.clear()
    return
  }
  const digits = accountNumber.replace(/\D/g, '')
  detectCache.delete(digits)
}

/**
 * Detect bank(s) from a 10-digit NUBAN.
 * Probes popular / phone-wallet rails and returns every successful match so the
 * UI can ask the user to pick when OPay / PalmPay / etc. all resolve.
 */
export async function detectBankFromNuban(
  accountNumber: string,
  banks?: Array<{ name: string; code: string }>,
): Promise<DetectBankResult> {
  const digits = accountNumber.replace(/\D/g, '')
  if (!/^\d{10}$/.test(digits)) return { matches: [] }

  const cached = detectCache.get(digits)
  if (cached && Date.now() - cached.at < DETECT_CACHE_TTL_MS) return cached.value

  const pool = banks?.length ? banks : offlineNgnBanks()
  const byCode = new Map<string, { name: string; code: string }>()
  for (const bank of [...NGN_BANKS, ...pool]) {
    const code = String(bank.code || '').trim()
    if (!code || code.includes('A')) continue
    if (!byCode.has(code)) byCode.set(code, { name: bank.name, code })
  }

  const list = [...byCode.values()]
  const checksumCodes = new Set(
    list.filter((bank) => isValidNubanForBank(digits, bank.code)).map((bank) => bank.code),
  )

  const ordered = [...list].sort(
    (a, b) =>
      priorityRank(a.code, checksumCodes.has(a.code)) -
        priorityRank(b.code, checksumCodes.has(b.code)) || a.name.localeCompare(b.name),
  )

  // Fast path: probe phone / fintech wallets only (small parallel set).
  // OPay/PalmPay/etc. collide here — return every hit without waiting on DMBs.
  const phoneCandidates = [
    ...new Map(
      ordered.filter((bank) => PHONE_WALLET_CODES.has(bank.code)).map((bank) => [bank.code, bank]),
    ).values(),
  ]
  const phoneMatches = await resolveAllMatches(digits, phoneCandidates)
  if (phoneMatches.length) {
    const result = { matches: sortMatches(phoneMatches) }
    detectCache.set(digits, { at: Date.now(), value: result })
    return result
  }

  // Traditional banks: checksum hits first, then a short top list (skip phone codes already tried).
  const traditional = ordered.filter((bank) => !PHONE_WALLET_CODES.has(bank.code))
  const checksumFirst = traditional.filter((bank) => checksumCodes.has(bank.code))
  const topTraditional = traditional.filter((bank) => !checksumCodes.has(bank.code)).slice(0, 10)
  const wave2 = [...new Map([...checksumFirst, ...topTraditional].map((b) => [b.code, b])).values()]
  if (wave2.length) {
    const second = await resolveAllMatches(digits, wave2)
    if (second.length) {
      const result = { matches: sortMatches(second) }
      detectCache.set(digits, { at: Date.now(), value: result })
      return result
    }
  }

  detectCache.delete(digits)
  return { matches: [] }
}

function sortMatches(matches: DetectedBank[]) {
  return [...matches].sort(
    (a, b) =>
      priorityRank(a.bank_code, PHONE_WALLET_CODES.has(a.bank_code)) -
        priorityRank(b.bank_code, PHONE_WALLET_CODES.has(b.bank_code)) ||
      a.bank_name.localeCompare(b.bank_name),
  )
}

async function resolveAllMatches(
  digits: string,
  candidates: Array<{ name: string; code: string }>,
): Promise<DetectedBank[]> {
  if (!candidates.length) return []

  const settled = await Promise.all(
    candidates.map(async (bank) => {
      try {
        // Server-side: no window — use plain timer.
        const resolved = await Promise.race([
          resolveNuban(digits, bank.code),
          new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error('resolve_timeout')), 2200)
          }),
        ])
        const accountName = String(resolved.account_name || '').trim()
        if (!accountName) return null
        return {
          bank_code: bank.code,
          bank_name: displayBankName(bank.name, bank.code),
          account_number: String(resolved.account_number || digits).replace(/\D/g, '') || digits,
          account_name: accountName,
        } satisfies DetectedBank
      } catch {
        return null
      }
    }),
  )

  const byCode = new Map<string, DetectedBank>()
  for (const row of settled) {
    if (!row) continue
    if (!byCode.has(row.bank_code)) byCode.set(row.bank_code, row)
  }
  return [...byCode.values()]
}
