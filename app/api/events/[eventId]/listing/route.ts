import { z } from 'zod'
import { ApiError, handleRouteError, successResponse } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { auditFromRequest } from '@/lib/api/audit-request'
import { readBuSession } from '@/lib/auth/bu-session'
import { resolveLiveCelebrantId, setLiveEventPublicListing, withLiveTiers } from '@/lib/events/live'

const bodySchema = z.object({
  /** When true, event appears on the public calendar. When false, invite-only / hidden. */
  listed_publicly: z.boolean(),
})

export async function PATCH(request: Request, context: { params: Promise<{ eventId: string }> }) {
  try {
    const user = await requireUser()
    const session = await readBuSession()
    const celebrantId = await resolveLiveCelebrantId({
      id: user.id,
      email: user.email,
      phone: session?.phone_e164 || session?.phone || null,
    })
    if (!celebrantId) {
      throw new ApiError(
        403,
        'NOT_LIVE_USER',
        'This signed-in account is not a live ɃU user. Sign out, then sign in with your ɃU ID (phone number) and PIN from the live ɃU app.',
      )
    }
    const { eventId } = await context.params
    const body = bodySchema.parse(await request.json())
    const updated = await setLiveEventPublicListing(eventId, celebrantId, body.listed_publicly)
    if ('error' in updated) {
      if (updated.code === 'NOT_FOUND') throw new ApiError(404, 'NOT_FOUND', updated.error)
      if (updated.code === 'FORBIDDEN') throw new ApiError(403, 'FORBIDDEN', updated.error)
      throw new ApiError(503, 'EVENT_UPDATE_FAILED', updated.error)
    }
    await auditFromRequest(request, { actorUserId: user.id, statusCode: 200 })
    const packed = withLiveTiers(updated.row)
    return successResponse(
      {
        event_id: packed.id,
        visibility: packed.visibility,
        listed_publicly: packed.visibility === 'PUBLIC',
      },
      body.listed_publicly ? 'Event listed publicly' : 'Event removed from public',
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
