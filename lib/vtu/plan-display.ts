import type { VtuCatalogItem, VtuDataPlan } from '@/lib/vtu/catalog'

export type DataPlanBucket = 'hot' | 'daily' | 'weekly' | 'monthly' | 'more'

export type ParsedDataPlan = {
  item: VtuDataPlan
  size: string
  validity: string
  bucket: Exclude<DataPlanBucket, 'hot'>
  hotScore: number
}

const HOT_PRICES = new Set([100, 200, 500, 1000, 1500, 2000])

function daysFromValidity(text: string): number | null {
  const t = text.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!t) return null
  if (/\b(hr|hrs|hour|hours|24\s*hrs?)\b/.test(t)) return 1
  const day = t.match(/(\d+)\s*days?/)
  if (day) return Number(day[1])
  if (/\b1\s*day\b|\bdaily\b/.test(t)) return 1
  const week = t.match(/(\d+)\s*weeks?/)
  if (week) return Number(week[1]) * 7
  if (/\bweekly\b/.test(t)) return 7
  const month = t.match(/(\d+)\s*months?/)
  if (month) return Number(month[1]) * 30
  if (/\bmonthly\b|\b1\s*month\b/.test(t)) return 30
  const year = t.match(/(\d+)\s*years?/)
  if (year) return Number(year[1]) * 365
  if (/\byearly\b|\b1\s*year\b/.test(t)) return 365
  return null
}

function bucketFromDays(days: number | null): Exclude<DataPlanBucket, 'hot'> {
  if (days == null) return 'more'
  if (days <= 2) return 'daily'
  if (days <= 14) return 'weekly'
  if (days <= 45) return 'monthly'
  return 'more'
}

/** Strip noisy provider prefixes / embedded Naira amounts from VTpass names. */
export function parseDataPlan(item: VtuDataPlan): ParsedDataPlan {
  const raw = String(item.dataLabel || item.label || '').trim()
  let text = raw
    .replace(/^(MTN|Airtel|Glo|9\s*mobile|Etisalat)\s+/i, '')
    .replace(/\bSME\b/gi, 'SME')
    .trim()

  const sizeMatch = text.match(/(\d+(?:\.\d+)?)\s*(TB|GB|MB|KB)/i)
  const size = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}` : text.split(/[–\-]/)[0]?.trim() || text

  let validity = String(item.validity || '').trim()
  if (!validity) {
    const dash = text.match(/[–\-]\s*([^–\-()]+?)(?:\s*\(|$)/)
    const paren = text.match(/\(([^)]+)\)/)
    const named = text.match(
      /(\d+\s*-?\s*(?:day|days|hr|hrs|hour|hours|week|weeks|month|months|year|years)|daily|weekly|monthly|yearly)/i,
    )
    validity = (dash?.[1] || paren?.[1] || named?.[1] || '').trim()
  }

  const days = daysFromValidity(validity || text)
  const bucket = bucketFromDays(days)
  const isMega = /\b(SME|TB|year|2-?month|3-?month)\b/i.test(text) || item.naira >= 20000
  const popularPrice = HOT_PRICES.has(item.naira) || (item.naira >= 100 && item.naira <= 2500)
  let hotScore = 0
  if (!isMega && popularPrice) {
    if (days != null && days <= 2) hotScore += 40
    else if (days != null && days <= 7) hotScore += 28
    else if (days != null && days <= 30) hotScore += 18
    if (item.naira <= 500) hotScore += 18
    else if (item.naira <= 1000) hotScore += 14
    else if (item.naira <= 2000) hotScore += 10
    if (sizeMatch && /GB/i.test(sizeMatch[2]) && item.naira <= 2000) hotScore += 6
  }

  return { item, size, validity: validity || 'Plan', bucket, hotScore }
}

export function arrangeDataPlans(items: VtuCatalogItem[]) {
  const unique: VtuDataPlan[] = []
  const seenIds = new Set<string>()
  for (const item of items) {
    if (item.kind !== 'data') continue
    if (seenIds.has(item.id)) continue
    seenIds.add(item.id)
    unique.push(item)
  }
  const parsed = unique.map(parseDataPlan)

  const hot = [...parsed]
    .filter((p) => p.hotScore >= 24)
    .sort((a, b) => b.hotScore - a.hotScore || a.item.naira - b.item.naira)
    .slice(0, 6)

  const hotIds = new Set(hot.map((p) => p.item.id))
  const rest = parsed.filter((p) => !hotIds.has(p.item.id))

  const sections: Array<{ key: DataPlanBucket; title: string; plans: ParsedDataPlan[] }> = [
    { key: 'hot', title: 'Hot sales', plans: hot },
    {
      key: 'daily',
      title: 'Daily & quick',
      plans: rest.filter((p) => p.bucket === 'daily').sort((a, b) => a.item.naira - b.item.naira),
    },
    {
      key: 'weekly',
      title: 'Weekly',
      plans: rest.filter((p) => p.bucket === 'weekly').sort((a, b) => a.item.naira - b.item.naira),
    },
    {
      key: 'monthly',
      title: 'Monthly',
      plans: rest.filter((p) => p.bucket === 'monthly').sort((a, b) => a.item.naira - b.item.naira),
    },
    {
      key: 'more',
      title: 'More plans',
      plans: rest.filter((p) => p.bucket === 'more').sort((a, b) => a.item.naira - b.item.naira),
    },
  ]

  return sections.filter((s) => s.plans.length > 0)
}
