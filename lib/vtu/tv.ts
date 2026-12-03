export type TvProviderId = 'dstv' | 'gotv' | 'startimes' | 'showmax'

export type TvProvider = {
  id: TvProviderId
  name: string
  short: string
  /** Smartcard-style ID for cable; phone for Showmax. */
  accountLabel: string
  needsSubscriptionType: boolean
}

export const TV_PROVIDERS: TvProvider[] = [
  { id: 'dstv', name: 'DStv', short: 'DStv', accountLabel: 'Smartcard number', needsSubscriptionType: true },
  { id: 'gotv', name: 'GOtv', short: 'GOtv', accountLabel: 'Smartcard number', needsSubscriptionType: true },
  { id: 'startimes', name: 'StarTimes', short: 'StarTimes', accountLabel: 'Smartcard number', needsSubscriptionType: false },
  { id: 'showmax', name: 'Showmax', short: 'Showmax', accountLabel: 'Phone number', needsSubscriptionType: false },
]

export type TvBouquet = {
  id: string
  name: string
  naira: number
  variationCode: string
}

export function findTvProvider(id: string): TvProvider | null {
  return TV_PROVIDERS.find((p) => p.id === id) ?? null
}

export const TV_SANDBOX_SMARTCARD = '1212121212'
