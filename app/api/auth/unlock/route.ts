import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { pinSchema } from '@/lib/auth/pin'
import { verifySessionPin } from '@/lib/auth/verify-session-pin'

const schema = z.object({
  pin: pinSchema,
})

/** Soft app unlock — verifies account PIN while bu_session stays logged in. */
export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const [body, session] = await Promise.all([
      request.json().then((json) => schema.parse(json)),
      readBuSession(),
    ])
    const phone = session?.phone_e164 || session?.phone || user.phone || null
    const pinCheck = await verifySessionPin({
      userId: user.id,
      phone,
      pin: body.pin,
    })
    if ('wrongPin' in pinCheck) {
      throw new ApiError(401, 'WRONG_PIN', 'Incorrect PIN.')
    }
    if ('pinNotSet' in pinCheck) {
      throw new ApiError(400, 'PIN_NOT_SET', 'Set your PIN at signup before unlocking.')
    }
    return successResponse({ unlocked: true }, 'Unlocked')
  } catch (error) {
    return handleRouteError(error)
  }
}
