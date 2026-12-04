import { handleRouteError, successResponse } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'
import { settleQualifiedPendingReferrals } from '@/lib/referrals'

/** Pay any pending referral where the friend already funded or spent ≥ Ƀ3,000. */
export async function POST() {
  try {
    const { db } = await requireAdmin()
    const paid = await settleQualifiedPendingReferrals(db, 200)
    return successResponse({ paid }, paid ? `Paid ${paid} missed referral bonus${paid === 1 ? '' : 'es'}.` : 'No missed referral bonuses waiting.')
  } catch (error) {
    return handleRouteError(error)
  }
}
