/** Worldwide seasonal greeting cards for Bucks transfer vouchers (Africa/Lagos calendar). */

export type SeasonalGreetingId =
  | 'christmas'
  | 'new_year'
  | 'valentine'
  | 'easter'
  | 'ramadan'
  | 'eid'
  | 'mothers_day'
  | 'fathers_day'
  | 'back_to_school'
  | 'harvest'
  | 'always'

export type SeasonalGreeting = {
  id: SeasonalGreetingId
  label: string
  eyebrow: string
  headline: string
  /** Short blessing / greeting on the stub */
  greeting: string
  /** Marketing lines that shuffle on the card */
  slogans: string[]
  /** Accent colors (Bucks-harmonized) */
  accent: string
  accentSoft: string
  panelFrom: string
  panelTo: string
  /** Prefer JPEG for PDF embed; PNG/JPG ok for on-screen */
  art: string
  artAlt: string
}

function lagosParts(now = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  })
  const parts = fmt.formatToParts(now)
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1)
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? 1)
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear())
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon'
  return { month, day, year, weekday }
}

/** Western Easter Sunday (Anonymous Gregorian algorithm). */
function easterSunday(year: number) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return { month, day }
}

function dayOfYear(month: number, day: number) {
  const days = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
  return days[month - 1] + day
}

function nthSundayOfMonth(year: number, month: number, n: number) {
  // Find the n-th Sunday in month (1-indexed n) using UTC noon Lagos-approx via Date.UTC
  let count = 0
  for (let day = 1; day <= 31; day += 1) {
    const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0))
    if (dt.getUTCMonth() !== month - 1) break
    if (dt.getUTCDay() === 0) {
      count += 1
      if (count === n) return day
    }
  }
  return 1
}

/**
 * Approximate Hijri-adjacent windows for 2025–2027 (Lagos civil dates).
 * Good enough for voucher art windows; not a full lunar calculator.
 */
function islamicWindows(year: number) {
  if (year <= 2025) {
    return {
      ramadan: { start: dayOfYear(2, 28), end: dayOfYear(3, 30) },
      eidFitr: { start: dayOfYear(3, 30), end: dayOfYear(4, 3) },
      eidAdha: { start: dayOfYear(6, 6), end: dayOfYear(6, 10) },
    }
  }
  if (year === 2026) {
    return {
      ramadan: { start: dayOfYear(2, 17), end: dayOfYear(3, 19) },
      eidFitr: { start: dayOfYear(3, 19), end: dayOfYear(3, 23) },
      eidAdha: { start: dayOfYear(5, 26), end: dayOfYear(5, 30) },
    }
  }
  return {
    ramadan: { start: dayOfYear(2, 7), end: dayOfYear(3, 9) },
    eidFitr: { start: dayOfYear(3, 9), end: dayOfYear(3, 13) },
    eidAdha: { start: dayOfYear(5, 16), end: dayOfYear(5, 20) },
  }
}

const BUCKS_CORE_SLOGANS = [
  'Use Ƀucks',
  'Send gifts that arrive now',
  'Love travels as ɃU',
  'Fund once. Gift anytime.',
  'A voucher beats distance',
  'Celebrate with Ƀucks',
]

export const SEASONAL_GREETINGS: Record<SeasonalGreetingId, SeasonalGreeting> = {
  christmas: {
    id: 'christmas',
    label: 'Christmas',
    eyebrow: 'Season of joy',
    headline: 'Merry Christmas',
    greeting: 'Joy to your wallet & theirs',
    slogans: [
      'Send Christmas joy as ɃU',
      'Gift Ƀucks this Christmas',
      'Use Ƀucks · Share the season',
      'Distance can’t stop Christmas love',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#22e0ff',
    accentSoft: '#7eecff',
    panelFrom: '#1a1030',
    panelTo: '#0b1733',
    art: '/season/hat.jpg',
    artAlt: 'Christmas Santa hat and festive gifts',
  },
  new_year: {
    id: 'new_year',
    label: 'New Year',
    eyebrow: 'New year · New joy',
    headline: 'Happy New Year',
    greeting: 'Start the year with generosity',
    slogans: [
      'Send New Year ɃU',
      'First gift of the year',
      'Use Ƀucks into 2026',
      'Celebrate the turn with Ƀucks',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#fbbf24',
    accentSoft: '#fde68a',
    panelFrom: '#141a3a',
    panelTo: '#0b1733',
    art: '/season/composition.jpg',
    artAlt: 'Festive New Year gifts and sparkle',
  },
  valentine: {
    id: 'valentine',
    label: "Valentine's Day",
    eyebrow: 'Season of love',
    headline: 'Happy Valentine’s',
    greeting: 'Love that lands instantly',
    slogans: [
      'Send love as ɃU',
      'A voucher says I care',
      'Use Ƀucks for someone special',
      'Gift from the heart',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#ff2d95',
    accentSoft: '#ff9ec8',
    panelFrom: '#2a1030',
    panelTo: '#0b1733',
    art: '/season/greetings/valentine.jpg',
    artAlt: 'Valentine hearts and gift card',
  },
  easter: {
    id: 'easter',
    label: 'Easter',
    eyebrow: 'Season of hope',
    headline: 'Happy Easter',
    greeting: 'Blessings you can send',
    slogans: [
      'Share Easter joy with Ƀucks',
      'Send a blessing as ɃU',
      'Use Ƀucks this Easter',
      'Hope travels as a voucher',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#a3e635',
    accentSoft: '#d9f99d',
    panelFrom: '#14241a',
    panelTo: '#0b1733',
    art: '/season/greetings/easter.jpg',
    artAlt: 'Easter spring floral greeting',
  },
  ramadan: {
    id: 'ramadan',
    label: 'Ramadan',
    eyebrow: 'Ramadan Kareem',
    headline: 'Ramadan Kareem',
    greeting: 'Give with a generous heart',
    slogans: [
      'Give Ƀucks this Ramadan',
      'Sadaqah that arrives now',
      'Use Ƀucks to bless someone',
      'Share provision as ɃU',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#22e0ff',
    accentSoft: '#a5f3fc',
    panelFrom: '#0f1f3a',
    panelTo: '#07101f',
    art: '/season/greetings/ramadan.jpg',
    artAlt: 'Ramadan crescent and lantern greeting',
  },
  eid: {
    id: 'eid',
    label: 'Eid',
    eyebrow: 'Eid Mubarak',
    headline: 'Eid Mubarak',
    greeting: 'Celebrate with a gift of ɃU',
    slogans: [
      'Eid gifts with Ƀucks',
      'Send Eid joy as ɃU',
      'Use Ƀucks this Eid',
      'A voucher for celebration',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#fbbf24',
    accentSoft: '#fde68a',
    panelFrom: '#1a1830',
    panelTo: '#0b1733',
    art: '/season/greetings/eid.jpg',
    artAlt: 'Eid festive greeting card',
  },
  mothers_day: {
    id: 'mothers_day',
    label: "Mother's Day",
    eyebrow: 'For the ones who raised us',
    headline: 'Happy Mother’s Day',
    greeting: 'Thank her with Ƀucks',
    slogans: [
      'Send Mum a Ƀucks gift',
      'Use Ƀucks to say thank you',
      'A voucher she’ll feel',
      'Celebrate Mum today',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#fb7185',
    accentSoft: '#fecdd3',
    panelFrom: '#2a1424',
    panelTo: '#0b1733',
    art: '/season/greetings/mothers-day.jpg',
    artAlt: "Mother's Day floral greeting",
  },
  fathers_day: {
    id: 'fathers_day',
    label: "Father's Day",
    eyebrow: 'For the ones who show up',
    headline: 'Happy Father’s Day',
    greeting: 'Honour him with ɃU',
    slogans: [
      'Send Dad a Ƀucks gift',
      'Use Ƀucks to honour Dad',
      'A voucher that says thanks',
      'Celebrate Dad today',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#2f7bff',
    accentSoft: '#93c5fd',
    panelFrom: '#101828',
    panelTo: '#0b1733',
    art: '/season/greetings/fathers-day.jpg',
    artAlt: "Father's Day greeting card",
  },
  back_to_school: {
    id: 'back_to_school',
    label: 'Back to school',
    eyebrow: 'New term energy',
    headline: 'Back to school',
    greeting: 'Support their next chapter',
    slogans: [
      'Send school support as ɃU',
      'Use Ƀucks for the new term',
      'Fuel · fare · books — gift ɃU',
      'Help them start strong',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#22e0ff',
    accentSoft: '#7eecff',
    panelFrom: '#102030',
    panelTo: '#0b1733',
    art: '/season/gift-open.jpg',
    artAlt: 'Gift ready for back to school',
  },
  harvest: {
    id: 'harvest',
    label: 'Harvest season',
    eyebrow: 'Season of gratitude',
    headline: 'Grateful season',
    greeting: 'Share the harvest as ɃU',
    slogans: [
      'Give thanks with Ƀucks',
      'Send gratitude as ɃU',
      'Use Ƀucks to bless family',
      'Share abundance',
      ...BUCKS_CORE_SLOGANS,
    ],
    accent: '#f59e0b',
    accentSoft: '#fcd34d',
    panelFrom: '#241810',
    panelTo: '#0b1733',
    art: '/season/gifts-white.jpg',
    artAlt: 'Harvest gifts and warmth',
  },
  always: {
    id: 'always',
    label: 'Anytime gift',
    eyebrow: 'Digital voucher',
    headline: 'A gift that moves',
    greeting: 'Send Ƀucks anytime',
    slogans: [
      'Use Ƀucks',
      'Send gifts that arrive now',
      'Love travels as ɃU',
      'Fund once. Gift anytime.',
      'Celebrate with Ƀucks',
      'A voucher beats distance',
    ],
    accent: '#22e0ff',
    accentSoft: '#7eecff',
    panelFrom: '#142a56',
    panelTo: '#0b1733',
    art: '/season/ticket-gifts.jpg',
    artAlt: 'Bucks digital gift voucher',
  },
}

export function getActiveSeasonalGreeting(now = new Date()): SeasonalGreeting {
  const { month, day, year } = lagosParts(now)
  const doy = dayOfYear(month, day)
  const easter = easterSunday(year)
  const easterDoy = dayOfYear(easter.month, easter.day)
  const mothers = nthSundayOfMonth(year, 5, 2)
  const fathers = nthSundayOfMonth(year, 6, 3)
  const islamic = islamicWindows(year)

  // Priority: short holidays first, then longer seasons
  if (month === 2 && day >= 1 && day <= 14) return SEASONAL_GREETINGS.valentine
  if (doy >= easterDoy - 7 && doy <= easterDoy + 1) return SEASONAL_GREETINGS.easter
  if (doy >= islamic.eidFitr.start && doy <= islamic.eidFitr.end) return SEASONAL_GREETINGS.eid
  if (doy >= islamic.eidAdha.start && doy <= islamic.eidAdha.end) return SEASONAL_GREETINGS.eid
  if (doy >= islamic.ramadan.start && doy < islamic.eidFitr.start) return SEASONAL_GREETINGS.ramadan
  if (month === 5 && day >= mothers - 3 && day <= mothers + 1) return SEASONAL_GREETINGS.mothers_day
  if (month === 6 && day >= fathers - 3 && day <= fathers + 1) return SEASONAL_GREETINGS.fathers_day
  if (month === 12 && day >= 1 && day <= 26) return SEASONAL_GREETINGS.christmas
  if ((month === 12 && day >= 27) || (month === 1 && day <= 7)) return SEASONAL_GREETINGS.new_year
  if (month === 9 && day <= 20) return SEASONAL_GREETINGS.back_to_school
  if (month === 11 && day >= 20 && day <= 30) return SEASONAL_GREETINGS.harvest

  return SEASONAL_GREETINGS.always
}

export function seasonalSloganIndex(greeting: SeasonalGreeting, now = new Date()) {
  const { day, month } = lagosParts(now)
  // Stable per Lagos day, then UI can also animate through the list
  return (dayOfYear(month, day) + greeting.slogans.length * 3) % greeting.slogans.length
}

export function seasonalSlogan(greeting: SeasonalGreeting, now = new Date(), offset = 0) {
  const idx = (seasonalSloganIndex(greeting, now) + offset) % greeting.slogans.length
  return greeting.slogans[idx] ?? greeting.slogans[0]
}

export function isSeasonalGreetingPreview() {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const raw = params.get('greeting') ?? params.get('seasonCard')
  if (!raw) return null
  const id = raw.toLowerCase().replace(/[-\s]/g, '_') as SeasonalGreetingId
  return SEASONAL_GREETINGS[id] ?? null
}

export function resolveSeasonalGreeting(now = new Date()): SeasonalGreeting {
  return isSeasonalGreetingPreview() ?? getActiveSeasonalGreeting(now)
}
