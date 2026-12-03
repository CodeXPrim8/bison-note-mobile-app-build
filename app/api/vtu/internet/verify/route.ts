import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { isVtuPublicEnabled } from '@/lib/vtu/provider'
import { verifySmile, verifySmsclone } from '@/lib/vtu/purchase-internet'

const schema = z.object({
  provider: z.enum(['smile-direct', 'smsclone']),
  account: z.string().min(2).max(120),
})

export async function POST(request: Request) {
  try {
    if (!isVtuPublicEnabled()) {
      throw new ApiError(503, 'VTU_COMING_SOON', 'Internet / SMS top-ups are coming soon.')
    }
    await requireUser()
    const body = schema.parse(await request.json())
    if (body.provider === 'smile-direct') {
      return successResponse(await verifySmile(body.account))
    }
    return successResponse(await verifySmsclone(body.account))
  } catch (error) {
    return handleRouteError(error)
  }
}
