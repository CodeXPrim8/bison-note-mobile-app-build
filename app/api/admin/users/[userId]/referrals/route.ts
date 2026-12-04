import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'
import { getAdminUserReferralGraph } from '@/lib/admin/referrals'
import { getAdminUser } from '@/lib/admin/users'

export async function GET(_request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const { db } = await requireAdmin()
    const { userId } = await context.params
    const listed = await getAdminUser(db, userId)
    if (!listed) throw new ApiError(404, 'NOT_FOUND', 'User not found')
    const graph = await getAdminUserReferralGraph(db, userId)
    return successResponse({
      user: {
        id: listed.id,
        name: listed.name,
        phone: listed.phone,
        email: listed.email,
        naira: listed.naira,
        bu: listed.bu,
      },
      ...graph,
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
