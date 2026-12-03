import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { pinSchema } from '@/lib/auth/pin'
import { verifySessionPin } from '@/lib/auth/verify-session-pin'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { isVtuPublicEnabled } from '@/lib/vtu/provider'
import { purchaseSmile, purchaseSmsclone } from '@/lib/vtu/purchase-internet'

const schema = z.object({
  provider: z.enum(['smile-direct', 'smsclone']),
  account: z.string().min(2).max(120),
  phone: z.string().min(7).max(20),
  pin: pinSchema,
  // Smile
  smile_account_id: z.string().min(8).max(20).optional(),
  variation_code: z.string().min(1).max(40).optional(),
  customer_name: z.string().max(120).optional().nullable(),
  // SMSclone
  amount_naira: z.number().int().min(50).max(1000000).optional(),
})

export async function POST(request: Request) {
  try {
    if (!isVtuPublicEnabled()) {
      throw new ApiError(503, 'VTU_COMING_SOON', 'Internet / SMS top-ups are coming soon.')
    }
    const user = await requireUser()
    const [body, session] = await Promise.all([request.json().then((json) => schema.parse(json)), readBuSession()])
    const phone = session?.phone_e164 || session?.phone
    const userId =
      (await resolveLiveCelebrantId({
        id: user.id,
        email: user.email,
        phone: session?.phone_e164 || session?.phone || null,
      })) || user.id
    const pinCheck = await verifySessionPin({ userId, phone, pin: body.pin })
    if ('wrongPin' in pinCheck) throw new ApiError(401, 'WRONG_PIN', 'Incorrect transaction PIN.')
    if ('pinNotSet' in pinCheck) {
      throw new ApiError(400, 'PIN_NOT_SET', 'Create your transaction PIN at signup before this purchase.')
    }

    if (body.provider === 'smile-direct') {
      if (!body.smile_account_id || !body.variation_code) {
        throw new ApiError(400, 'INVALID_PRODUCT', 'Choose a Smile account and package.')
      }
      const result = await purchaseSmile({
        userId,
        email: body.account,
        accountId: body.smile_account_id,
        variationCode: body.variation_code,
        phone: body.phone,
        customerName: body.customer_name,
      })
      return successResponse(result)
    }

    if (body.amount_naira == null) {
      throw new ApiError(400, 'INVALID_AMOUNT', 'Enter an amount to fund SMSclone.')
    }
    const result = await purchaseSmsclone({
      userId,
      username: body.account,
      amountNaira: body.amount_naira,
      phone: body.phone,
    })
    return successResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
