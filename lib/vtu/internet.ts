export type InternetProviderId = 'smile-direct' | 'smsclone'

export type InternetProvider = {
  id: InternetProviderId
  name: string
  short: string
  accountLabel: string
  /** Smile uses fixed packages; SMSClone is flexible amount. */
  mode: 'packages' | 'amount'
}

const ALL_INTERNET_PROVIDERS: InternetProvider[] = [
  {
    id: 'smile-direct',
    name: 'Smile',
    short: 'Smile',
    accountLabel: 'Smile account / phone',
    mode: 'packages',
  },
  {
    id: 'smsclone',
    name: 'SMSclone.com',
    short: 'SMSclone',
    accountLabel: 'SMSclone username or email',
    mode: 'amount',
  },
]

/** Providers shown in the Internet top-up UI (SMSclone hidden for now). */
export const INTERNET_PROVIDERS: InternetProvider[] = ALL_INTERNET_PROVIDERS.filter(
  (p) => p.id !== 'smsclone',
)

export function findInternetProvider(id: string): InternetProvider | null {
  return ALL_INTERNET_PROVIDERS.find((p) => p.id === id) ?? null
}

export const SMILE_SANDBOX_ACCOUNT = '08011111111'
export const SMILE_SANDBOX_EMAIL = 'tester@sandbox.com'
