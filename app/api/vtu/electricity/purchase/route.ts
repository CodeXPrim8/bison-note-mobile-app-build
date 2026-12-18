import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { pinSchema } from '@/lib/auth/pin'
import { verifySessionPin } from '@/lib/auth/verify-session-pin'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { findElectricityDisco, type ElectricityDiscoId } from '@/lib/vtu/electricity'
import { isVtuPublicEnabled } from '@/lib/vtu/provider'
import { purchaseElectricity } from '@/lib/vtu/purchase-electricity'

const schema = z.object({
  disco: z.string().min(3).max(40),
  meter_number: z.string().min(8).max(24),
  meter_type: z.enum(['prepaid', 'postpaid']),
  amount_naira: z.number().int().min(1000).max(100000),
  phone: z.string().max(20).optional().nullable(),
  customer_name: z.string().max(120).optional().nullable(),
  claim_cashback: z.boolean().optional().default(false),
  pin: pinSchema,
})

export async function POST(request: Request) {
  try {
    if (!isVtuPublicEnabled()) {
      throw new ApiError(503, 'VTU_COMING_SOON', 'Electricity payments are coming soon.')
    }
    const user = await requireUser()
    const [body, session] = await Promise.all([request.json().then((json) => schema.parse(json)), readBuSession()])
    if (!findElectricityDisco(body.disco)) {
      throw new ApiError(400, 'INVALID_DISCO', 'Choose a valid electricity company.')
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
      throw new ApiError(400, 'PIN_NOT_SET', 'Create your transaction PIN at signup before paying electricity.')
    }

    const receiptPhone = (body.phone || '').trim() || phone || ''
    const result = await purchaseElectricity({
      userId,
      discoId: body.disco as ElectricityDiscoId,
      meterNumber: body.meter_number,
      meterType: body.meter_type,
      amountNaira: body.amount_naira,
      phone: receiptPhone,
      customerName: body.customer_name,
      claimCashback: body.claim_cashback,
    })

    return successResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
