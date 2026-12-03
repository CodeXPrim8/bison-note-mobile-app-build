import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { findTvProvider, type TvProviderId } from '@/lib/vtu/tv'
import { isVtuPublicEnabled } from '@/lib/vtu/provider'
import { verifyTvSmartcard } from '@/lib/vtu/purchase-tv'

const schema = z.object({
  provider: z.string().min(3).max(20),
  smartcard: z.string().min(8).max(24),
})

export async function POST(request: Request) {
  try {
    if (!isVtuPublicEnabled()) {
      throw new ApiError(503, 'VTU_COMING_SOON', 'TV subscriptions are coming soon.')
    }
    await requireUser()
    const body = schema.parse(await request.json())
    if (!findTvProvider(body.provider)) {
      throw new ApiError(400, 'INVALID_TV_PROVIDER', 'Choose a valid TV provider.')
    }
    const result = await verifyTvSmartcard({
      providerId: body.provider as TvProviderId,
      smartcard: body.smartcard,
    })
    return successResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
