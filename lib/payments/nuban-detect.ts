import { resolveNuban } from '@/lib/payments/paystack'
import { NGN_BANKS, displayBankName, offlineNgnBanks } from '@/lib/payments/ngn-banks'

export type DetectedBank = {
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
}

/** Popular send targets first — same idea as OPay probing frequent banks. */
const PROBE_PRIORITY = [
  '999992',
  '999991',
  '50515',
  '50211',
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
  '566',
  '50126',
  '51318',
  '51310',
  '125',
  '305',
  '100004',
  '100033',
]

/** Only successful detects are cached — never cache misses. */
const DETECT_CACHE_TTL_MS = 10 * 60_000
const detectCache = new Map<string, { at: number; value: DetectedBank }>()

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
  // Checksum match boosts a bank but never excludes others.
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
 * Detect bank from a 10-digit NUBAN:
 * checksum only reorders candidates; popular banks are always probed;
 * misses are never cached so retries stay live.
 */
export async function detectBankFromNuban(
  accountNumber: string,
  banks?: Array<{ name: string; code: string }>,
): Promise<DetectedBank | null> {
  const digits = accountNumber.replace(/\D/g, '')
  if (!/^\d{10}$/.test(digits)) return null

  const cached = detectCache.get(digits)
  if (cached && Date.now() - cached.at < DETECT_CACHE_TTL_MS) return cached.value

  // Prefer a small offline list — never wait on the full Paystack bank catalog first.
  const pool = banks?.length ? banks : offlineNgnBanks()
  const byCode = new Map<string, { name: string; code: string }>()
  for (const bank of [...NGN_BANKS, ...pool]) {
    const code = String(bank.code || '').trim()
    if (!code || code.includes('A')) continue // e.g. 035A — resolve via 035
    if (!byCode.has(code)) byCode.set(code, { name: bank.name, code })
  }

  const list = [...byCode.values()]
  const checksumCodes = new Set(
    list.filter((bank) => isValidNubanForBank(digits, bank.code)).map((bank) => bank.code),
  )

  // Always include every priority bank present in the pool, then checksum hints, then the rest.
  const ordered = [...list].sort(
    (a, b) =>
      priorityRank(a.code, checksumCodes.has(a.code)) -
        priorityRank(b.code, checksumCodes.has(b.code)) || a.name.localeCompare(b.name),
  )

  const wave1 = ordered.slice(0, 20)
  const hit = await raceFirstResolve(digits, wave1)
  if (hit) {
    detectCache.set(digits, { at: Date.now(), value: hit })
    return hit
  }

  const wave2 = ordered.slice(20, 40)
  if (wave2.length) {
    const second = await raceFirstResolve(digits, wave2)
    if (second) {
      detectCache.set(digits, { at: Date.now(), value: second })
      return second
    }
  }

  // Do not cache misses — a failed attempt must not block the next try.
  detectCache.delete(digits)
  return null
}

async function raceFirstResolve(
  digits: string,
  candidates: Array<{ name: string; code: string }>,
): Promise<DetectedBank | null> {
  if (!candidates.length) return null

  return new Promise((resolve) => {
    let pending = candidates.length
    let settled = false

    for (const bank of candidates) {
      void resolveNuban(digits, bank.code)
        .then((resolved) => {
          if (settled) return
          if (!resolved.account_name) {
            pending -= 1
            if (pending <= 0) resolve(null)
            return
          }
          settled = true
          resolve({
            bank_code: bank.code,
            bank_name: displayBankName(bank.name, bank.code),
            account_number: resolved.account_number || digits,
            account_name: resolved.account_name,
          })
        })
        .catch(() => {
          pending -= 1
          if (!settled && pending <= 0) resolve(null)
        })
    }
  })
}
