import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { findElectricityDisco, type ElectricityDiscoId } from '@/lib/vtu/electricity'
import { isVtuPublicEnabled } from '@/lib/vtu/provider'
import { verifyElectricityMeter } from '@/lib/vtu/purchase-electricity'

const schema = z.object({
  disco: z.string().min(3).max(40),
  meter_number: z.string().min(8).max(24),
  meter_type: z.enum(['prepaid', 'postpaid']),
})

export async function POST(request: Request) {
  try {
    if (!isVtuPublicEnabled()) {
      throw new ApiError(503, 'VTU_COMING_SOON', 'Electricity payments are coming soon.')
    }
    await requireUser()
    const body = schema.parse(await request.json())
    if (!findElectricityDisco(body.disco)) {
      throw new ApiError(400, 'INVALID_DISCO', 'Choose a valid electricity company.')
    }
    const result = await verifyElectricityMeter({
      discoId: body.disco as ElectricityDiscoId,
      meterNumber: body.meter_number,
      meterType: body.meter_type,
    })
    return successResponse(result)
  } catch (error) {
    return handleRouteError(error)
  }
}
