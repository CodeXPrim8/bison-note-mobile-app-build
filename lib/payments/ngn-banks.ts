import { NGN_BANKS_CATALOG } from '@/lib/payments/ngn-banks-catalog'

/** Preferred banks shown first / used for quick offline picks. Full catalog is live from Paystack. */
export const NGN_BANKS = [
  { name: 'Access Bank', code: '044' },
  { name: 'Access Bank (Diamond)', code: '063' },
  { name: 'Citibank Nigeria', code: '023' },
  { name: 'Ecobank Nigeria', code: '050' },
  { name: 'Fidelity Bank', code: '070' },
  { name: 'First Bank of Nigeria', code: '011' },
  { name: 'FCMB', code: '214' },
  { name: 'Globus Bank', code: '103' },
  { name: 'Guaranty Trust Bank', code: '058' },
  { name: 'Heritage Bank', code: '030' },
  { name: 'Jaiz Bank', code: '301' },
  { name: 'Keystone Bank', code: '082' },
  { name: 'Kuda Bank', code: '50211' },
  { name: 'Moniepoint MFB', code: '50515' },
  { name: 'OPay', code: '999992' },
  { name: 'PalmPay', code: '999991' },
  { name: 'Nomba', code: '110028' },
  { name: 'Polaris Bank', code: '076' },
  { name: 'Providus Bank', code: '101' },
  { name: 'Stanbic IBTC Bank', code: '221' },
  { name: 'Standard Chartered Bank', code: '068' },
  { name: 'Sterling Bank', code: '232' },
  { name: 'Union Bank of Nigeria', code: '032' },
  { name: 'United Bank for Africa', code: '033' },
  { name: 'Unity Bank', code: '215' },
  { name: 'Wema Bank', code: '035' },
  { name: 'ALAT by WEMA', code: '035A' },
  { name: 'Zenith Bank', code: '057' },
  { name: 'Titan Trust Bank', code: '102' },
  { name: 'SunTrust Bank', code: '100' },
  { name: 'PremiumTrust Bank', code: '105' },
  { name: 'Optimus Bank', code: '107' },
  { name: 'Parallex Bank', code: '104' },
  { name: 'TAJ Bank', code: '302' },
  { name: 'Lotus Bank', code: '303' },
  { name: 'Carbon', code: '565' },
  { name: 'Eyowo', code: '50126' },
  { name: 'Fairmoney Microfinance Bank', code: '51318' },
  { name: 'VFD Microfinance Bank', code: '566' },
  { name: 'VBank (VFD)', code: '566' },
  { name: 'Sparkle Microfinance Bank', code: '51310' },
  { name: 'Rubies MFB', code: '125' },
  { name: 'Mint Finex MFB', code: '50304' },
  { name: 'Tangerine Money', code: '51269' },
  { name: 'Kredi Money MFB', code: '50200' },
  { name: 'Safe Haven MFB', code: '51113' },
  { name: 'GoMoney', code: '100022' },
  { name: 'Paga', code: '100002' },
  { name: 'PayAttitude Online', code: '110001' },
  { name: 'Paystack-Titan', code: '100039' },
  { name: 'Airtel Smartcash PSB', code: '120004' },
  { name: 'MTN Momo PSB', code: '120003' },
  { name: 'Hope PSB', code: '120002' },
  { name: '9mobile 9Payment Service Bank', code: '120001' },
] as const

/** Offline / no-Paystack fallback: preferred banks + broader static catalog. */
export function offlineNgnBanks(): Array<{ name: string; code: string }> {
  const byCode = new Map<string, { name: string; code: string }>()
  for (const bank of NGN_BANKS_CATALOG) byCode.set(bank.code, { name: bank.name, code: bank.code })
  for (const bank of NGN_BANKS) byCode.set(bank.code, { name: bank.name, code: bank.code })
  return [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name))
}

const aliases: Record<string, string> = {
  gtbank: '058',
  gtb: '058',
  'guaranty trust bank': '058',
  access: '044',
  'access bank': '044',
  zenith: '057',
  'zenith bank': '057',
  uba: '033',
  'first bank': '011',
  firstbank: '011',
  kuda: '50211',
  'kuda bank': '50211',
  opay: '999992',
  'opay digital': '999992',
  'opay digital services': '999992',
  'opay digital services limited': '999992',
  paycom: '999992',
  palmpay: '999991',
  moniepoint: '50515',
  'moniepoint mfb': '50515',
  'moniepoint microfinance bank': '50515',
  nomba: '110028',
  fairmoney: '51318',
  'fair money': '51318',
  'fairmoney microfinance bank': '51318',
  carbon: '565',
  eyowo: '50126',
  vfd: '566',
  vbank: '566',
  'v bank': '566',
  sparkle: '51310',
  rubies: '125',
  mint: '50304',
  mintyn: '50304',
  'mint finex': '50304',
  gomoney: '100022',
  'go money': '100022',
  paga: '100002',
  alat: '035A',
  'alat by wema': '035A',
  smartcash: '120004',
  'airtel smartcash': '120004',
  momo: '120003',
  'mtn momo': '120003',
  'mtn momo psb': '120003',
  hope: '120002',
  'hope psb': '120002',
  tangerine: '51269',
  'kredi money': '50200',
  'safe haven': '51113',
  optimus: '107',
  'titan trust': '102',
  titan: '102',
  payattitude: '110001',
}

const extraCodes: Record<string, string[]> = {
  '999992': ['999992', '305', '100004'],
  '305': ['999992', '305', '100004'],
  '100004': ['999992', '305', '100004'],
  '999991': ['999991', '100033'],
  '100033': ['999991', '100033'],
  '50211': ['50211', '090267'],
  '090267': ['50211', '090267'],
  '50515': ['50515', '090405'],
  '090405': ['50515', '090405'],
}

export function bankCodeFromName(name: string) {
  const trimmed = name.trim()
  const pool = [...NGN_BANKS, ...NGN_BANKS_CATALOG]
  const exact = pool.find((bank) => bank.name.toLowerCase() === trimmed.toLowerCase())
  if (exact) return exact.code
  const compact = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if (aliases[compact]) return aliases[compact]
  if (/opay|paycom/i.test(compact)) return '999992'
  if (/palmpay/i.test(compact)) return '999991'
  const partial = pool.find(
    (bank) =>
      bank.name.toLowerCase().includes(compact) || compact.includes(bank.name.toLowerCase().split(' ')[0] ?? ''),
  )
  return partial?.code ?? ''
}

export function payoutBankCodes(bankCode: string, bankName: string) {
  const primary = (bankCode || bankCodeFromName(bankName)).trim()
  const extras = extraCodes[primary] ?? extraCodes[bankCodeFromName(bankName)] ?? []
  const liveFirst = extras.filter(
    (code) => code === '999992' || code === '999991' || code === '50211' || code === '50515',
  )
  return [...new Set([...liveFirst, primary, ...extras].filter(Boolean))]
}

export function displayBankName(name: string, code?: string) {
  if (/paycom|opay/i.test(name) || code === '999992' || code === '305' || code === '100004') return 'OPay'
  if (/palmpay/i.test(name) || code === '999991' || code === '100033') return 'PalmPay'
  return name
}

/** Paystack / CBN bank codes → Squad NIP codes for payouts. */
const SQUAD_NIP: Record<string, string> = {
  '044': '000014',
  '023': '000009',
  '050': '000010',
  '070': '000007',
  '011': '000016',
  '214': '000003',
  '103': '000027',
  '058': '000013',
  '030': '000020',
  '301': '000006',
  '082': '000002',
  '50211': '090267',
  '090267': '090267',
  '50515': '090405',
  '090405': '090405',
  '999992': '100004',
  '305': '100004',
  '100004': '100004',
  '999991': '100033',
  '100033': '100033',
  '076': '000008',
  '101': '000023',
  '221': '000012',
  '068': '000021',
  '232': '000001',
  '032': '000018',
  '033': '000004',
  '215': '000011',
  '035': '000017',
  '057': '000015',
  '063': '000014',
  '102': '000025',
  '100': '000022',
  '105': '000031',
  '302': '000026',
  '565': '100026',
  '50126': '090097',
  '566': '999001',
  '51310': '090325',
  '125': '090175',
}

export function squadNipCode(bankCode: string, bankName = '') {
  const codes = payoutBankCodes(bankCode, bankName)
  for (const code of codes) {
    if (SQUAD_NIP[code]) return SQUAD_NIP[code]
    if (/^\d{6}$/.test(code)) return code
  }
  const primary = (bankCode || bankCodeFromName(bankName)).trim()
  if (SQUAD_NIP[primary]) return SQUAD_NIP[primary]
  if (/^\d{6}$/.test(primary)) return primary
  return ''
}
