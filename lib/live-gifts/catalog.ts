/** Preview / future Live Gifts catalog — amounts in ₦ (= ɃU). */

export type LiveGiftId = 'spark' | 'rose' | 'fire' | 'crown' | 'legend'

export type LiveGiftTier = {
  id: LiveGiftId
  name: string
  amountNaira: number
  accent: string
  emoji: string
  blurb: string
}

export const LIVE_GIFT_TIERS: LiveGiftTier[] = [
  {
    id: 'spark',
    name: 'Spark',
    amountNaira: 200,
    accent: '#22e0ff',
    emoji: '✦',
    blurb: 'Quick hello',
  },
  {
    id: 'rose',
    name: 'Rose',
    amountNaira: 500,
    accent: '#ff2d95',
    emoji: '❀',
    blurb: 'Sweet support',
  },
  {
    id: 'fire',
    name: 'Fire',
    amountNaira: 2_000,
    accent: '#ff7a1a',
    emoji: '✧',
    blurb: 'Heat check',
  },
  {
    id: 'crown',
    name: 'Crown',
    amountNaira: 5_000,
    accent: '#f5c542',
    emoji: '♛',
    blurb: 'Royal energy',
  },
  {
    id: 'legend',
    name: 'Legend',
    amountNaira: 10_000,
    accent: '#8b5cf6',
    emoji: '★',
    blurb: 'Show stopper',
  },
]

export type LiveGiftEvent = {
  id: string
  giftId: LiveGiftId
  tiktokUsername: string
  amountNaira: number
  message?: string
  createdAt: number
  payMethod: 'bucks' | 'naira' | 'test'
}

export function giftById(id: LiveGiftId) {
  return LIVE_GIFT_TIERS.find((g) => g.id === id) ?? LIVE_GIFT_TIERS[0]
}

export function formatNaira(n: number) {
  return `₦${n.toLocaleString('en-NG')}`
}

export function normalizeTiktokUsername(raw: string) {
  const cleaned = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 24)
  return cleaned ? `@${cleaned}` : ''
}
