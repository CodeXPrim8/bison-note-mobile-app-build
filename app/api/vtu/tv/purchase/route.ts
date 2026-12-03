import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { pinSchema } from '@/lib/auth/pin'
import { verifySessionPin } from '@/lib/auth/verify-session-pin'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { findTvProvider, type TvProviderId } from '@/lib/vtu/tv'
import { isVtuPublicEnabled } from '@/lib/vtu/provider'
import { purchaseTv } from '@/lib/vtu/purchase-tv'

const schema = z.object({
  provider: z.string().min(3).max(20),
  smartcard: z.string().min(8).max(24),
  variation_code: z.string().min(2).max(80),
  phone: z.string().min(7).max(20),
  customer_name: z.string().max(120).optional().nullable(),
  pin: pinSchema,
})

export async function POST(request: Request) {
  try {
    if (!isVtuPublicEnabled()) {
      throw new ApiError(503, 'VTU_COMING_SOON', 'TV subscriptions are coming soon.')
    }
    const user = await requireUser()
    const [body, session] = await Promise.all([request.json().then((json) => schema.parse(json)), readBuSession()])
    if (!findTvProvider(body.provider)) {
      throw new ApiError(400, 'INVALID_TV_PROVIDER', 'Choose a valid TV provider.')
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
      throw new ApiError(400, 'PIN_NOT_SET', 'Create your transaction PIN at signup before buying TV.')
    }

    const result = await purchaseTv({
      userId,
      providerId: body.provider as TvProviderId,
      smartcard: body.smartcard,
      variationCode: body.variation_code,
      phone: body.phone,
      customerName: body.customer_name,
    })

    return successResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
