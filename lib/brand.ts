/**
 * Ƀucks brand — Midnight Mist
 * Soft lavender atmosphere (reference mist) over
 * Midnight Navy · Cyber Blue · Cyan · Purple · Magenta.
 */
export const BU_BRAND_NAVY = '#0b1733'
export const BU_BRAND_NAVY_DEEP = '#07101f'
export const BU_BRAND_NAVY_MID = '#142a56'
export const BU_BRAND_CYBER = '#2f7bff'
export const BU_BRAND_CYAN = '#22e0ff'
export const BU_BRAND_PURPLE = '#8b5cf6'
export const BU_BRAND_MAGENTA = '#ff2d95'
/** Soft lavender field from the mist reference. */
export const BU_BRAND_MIST = '#c9c8ea'
export const BU_BRAND_MIST_SOFT = '#e0dff5'
export const BU_BRAND_MIST_DEEP = '#6e6eab'
/** @deprecated Prefer BU_BRAND_MAGENTA / BU_BRAND_CYBER for new UI. */
export const BU_BRAND_RED = '#C41E3A'
export const BU_BRAND_DARK = BU_BRAND_NAVY_DEEP

export const BU_SITE_NAME = 'Ƀucks'
export const BU_SITE_TAGLINE =
  'A Digital Voucher, Payments and Event Management Platform.'
export const BU_SITE_PITCH =
  'Send vouchers. Make payments. Create events. Sell tickets. Enjoy more digital services.'
export const BU_SITE_TITLE = `Ƀucks — ${BU_SITE_TAGLINE}`
export const BU_SITE_DESCRIPTION = `Ƀucks is ${BU_SITE_TAGLINE.replace(/\.$/, '')}. ${BU_SITE_PITCH}`

export const BU_CANONICAL_ORIGIN = 'https://buapp.vercel.app'

/** Guest-facing support — change here to update Menu → Support. */
export const BU_SUPPORT_EMAIL = 'support@getbucks.com.ng'
/** Digits only for wa.me links. */
export const BU_SUPPORT_WHATSAPP = '2348131074911'
export const BU_SUPPORT_PHONE_DISPLAY = '+234 813 107 4911'

export function canonicalAppOrigin(origin?: string | null) {
  const raw = (origin ?? '').trim().replace(/\/$/, '')
  if (/bu-app\.vercel\.app/i.test(raw)) return BU_CANONICAL_ORIGIN
  return raw
}

/** Guest-facing links always go to the live Ƀucks site, never a paused Vercel alias. */
export function publicShareOrigin() {
  return BU_CANONICAL_ORIGIN
}
