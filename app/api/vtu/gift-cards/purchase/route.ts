import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { pinSchema } from '@/lib/auth/pin'
import { verifySessionPin } from '@/lib/auth/verify-session-pin'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { invoiceNumberFromId } from '@/lib/invoice/document'
import { findGiftCardBrand, findGiftCardPlan } from '@/lib/vtu/gift-cards'

const schema = z.object({
  brand_id: z.enum(['netflix', 'apple', 'spotify', 'google']),
  plan_id: z.string().min(2).max(40),
  pin: pinSchema,
})

function makePreviewCode(brandId: string) {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5)
  return `BUCKS-${brandId.slice(0, 3).toUpperCase()}-${stamp}`
}

export async function POST(request: Request) {
  try {
    throw new ApiError(503, 'VTU_COMING_SOON', 'More services are coming soon.')
    const user = await requireUser()
    const [body, session] = await Promise.all([
      request.json().then((json) => schema.parse(json)),
      readBuSession(),
    ])

    const brand = findGiftCardBrand(body.brand_id)
    const plan = findGiftCardPlan(body.brand_id, body.plan_id)
    if (!brand || !plan) {
      throw new ApiError(400, 'INVALID_PLAN', 'Choose a valid plan.')
    }

    const phone = session?.phone_e164 || session?.phone
    const userId =
      (await resolveLiveCelebrantId({
        id: user.id,
        email: user.email,
        phone: session?.phone_e164 || session?.phone || null,
      })) || user.id

    const pinCheck = await verifySessionPin({
      userId,
      phone,
      pin: body.pin,
    })
    if ('wrongPin' in pinCheck) {
      throw new ApiError(401, 'WRONG_PIN', 'Incorrect transaction PIN.')
    }
    if ('pinNotSet' in pinCheck) {
      throw new ApiError(400, 'PIN_NOT_SET', 'Create your transaction PIN at signup before buying.')
    }

    // Live Bondle fulfilment + wallet debit lands here once Business API is approved.
    // Until then: PIN-gated preview receipt (no ɃU debit).
    const reference = `gc_${body.brand_id}_${Date.now().toString(36)}`
    const redeemCode = makePreviewCode(body.brand_id)

    return successResponse({
      demo: true,
      reference,
      invoice_number: invoiceNumberFromId(reference),
      brand_id: brand.id,
      brand_name: brand.name,
      brand_logo: brand.logo,
      plan_id: plan.id,
      plan_name: plan.name,
      plan_detail: plan.detail,
      bu: plan.bucks,
      redeem_code: redeemCode,
      issued_at: new Date().toISOString(),
      message: 'Preview purchase — live gift-card codes unlock when Bondle (or backup supplier) is connected.',
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
