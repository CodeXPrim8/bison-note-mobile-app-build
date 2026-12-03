export type GiftCardBrandId = 'netflix' | 'apple' | 'spotify' | 'google'

export type GiftCardPlan = {
  id: string
  name: string
  detail: string
  /** Official / street monthly price in Naira. */
  market: number
  /** Bucks retail price in ɃU (= Naira). */
  bucks: number
}

export type GiftCardBrand = {
  id: GiftCardBrandId
  name: string
  blurb: string
  logo: string
  plans: GiftCardPlan[]
}

export const GIFT_CARD_BRANDS: GiftCardBrand[] = [
  {
    id: 'netflix',
    name: 'Netflix',
    blurb: 'Mobile · Basic · Standard · Premium',
    logo: '/brands/netflix.svg',
    plans: [
      { id: 'nf-mobile', name: 'Mobile', detail: '1 phone/tablet · SD · 1 month', market: 2500, bucks: 2350 },
      { id: 'nf-basic', name: 'Basic', detail: '1 screen · HD · 1 month', market: 4000, bucks: 3750 },
      { id: 'nf-standard', name: 'Standard', detail: '2 screens · Full HD · 1 month', market: 6500, bucks: 6100 },
      { id: 'nf-premium', name: 'Premium', detail: '4 screens · 4K · 1 month', market: 8500, bucks: 7990 },
    ],
  },
  {
    id: 'apple',
    name: 'Apple Music',
    blurb: 'Individual · Student · Family',
    logo: '/brands/apple.svg',
    plans: [
      { id: 'am-individual', name: 'Individual', detail: '1 account · 1 month', market: 1600, bucks: 1490 },
      { id: 'am-student', name: 'Student', detail: 'Verified student · 1 month', market: 900, bucks: 850 },
      { id: 'am-family', name: 'Family', detail: 'Up to 6 people · 1 month', market: 2500, bucks: 2350 },
    ],
  },
  {
    id: 'spotify',
    name: 'Spotify',
    blurb: 'Individual · Duo · Family',
    logo: '/brands/spotify.svg',
    plans: [
      { id: 'sp-individual', name: 'Individual', detail: '1 account · 1 month', market: 1600, bucks: 1490 },
      { id: 'sp-duo', name: 'Duo', detail: '2 accounts · 1 month', market: 2100, bucks: 1980 },
      { id: 'sp-family', name: 'Family', detail: 'Up to 6 accounts · 1 month', market: 2500, bucks: 2350 },
    ],
  },
  {
    id: 'google',
    name: 'Google Play',
    blurb: 'Store credit top-ups',
    logo: '/brands/googleplay.svg',
    plans: [
      { id: 'gp-2k', name: '₦2,000 credit', detail: 'Play Store balance', market: 2000, bucks: 1940 },
      { id: 'gp-5k', name: '₦5,000 credit', detail: 'Play Store balance', market: 5000, bucks: 4850 },
      { id: 'gp-10k', name: '₦10,000 credit', detail: 'Play Store balance', market: 10000, bucks: 9700 },
    ],
  },
]

export function findGiftCardBrand(id: string): GiftCardBrand | null {
  return GIFT_CARD_BRANDS.find((b) => b.id === id) ?? null
}

export function findGiftCardPlan(brandId: string, planId: string): GiftCardPlan | null {
  const brand = findGiftCardBrand(brandId)
  if (!brand) return null
  return brand.plans.find((p) => p.id === planId) ?? null
}

export type GiftCardTheme = {
  accent: string
  glow: string
  glow2: string
  ticketA: string
  ticketB: string
  ticketC: string
}

export function giftCardTheme(brandId: GiftCardBrandId): GiftCardTheme {
  if (brandId === 'netflix') {
    return {
      accent: '#e50914',
      glow: 'rgba(229,9,20,0.42)',
      glow2: 'rgba(229,9,20,0.16)',
      ticketA: '#1a1a1a',
      ticketB: '#0d0d0d',
      ticketC: '#050505',
    }
  }
  if (brandId === 'spotify') {
    return {
      accent: '#1db954',
      glow: 'rgba(29,185,84,0.35)',
      glow2: 'rgba(29,185,84,0.14)',
      ticketA: '#191919',
      ticketB: '#0f0f0f',
      ticketC: '#050505',
    }
  }
  return {
    accent: '#f5f5f7',
    glow: 'rgba(255,255,255,0.16)',
    glow2: 'rgba(255,255,255,0.08)',
    ticketA: '#2c2c2e',
    ticketB: '#1c1c1e',
    ticketC: '#0a0a0a',
  }
}
