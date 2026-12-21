import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { isOwnerSuperAdmin } from '@/lib/account/roles'
import { ApiError } from '@/lib/api/errors'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { createDataClient } from '@/lib/supabase/data'
import type { SupabaseClient } from '@supabase/supabase-js'

const LIVE_ID_TTL_MS = 5 * 60_000
const liveIdCache = new Map<string, { liveId: string; at: number }>()

export async function requireAdmin(): Promise<{
  user: { id: string; email?: string | null }
  liveId: string
  session: Awaited<ReturnType<typeof readBuSession>>
  db: SupabaseClient
}> {
  const user = await requireUser()
  const session = await readBuSession()
  const cachedLive = liveIdCache.get(user.id)
  let liveId: string
  if (cachedLive && Date.now() - cachedLive.at < LIVE_ID_TTL_MS) {
    liveId = cachedLive.liveId
  } else {
    liveId =
      (await resolveLiveCelebrantId({
        id: user.id,
        email: user.email,
        phone: session?.phone_e164 || session?.phone || null,
      })) || user.id
    liveIdCache.set(user.id, { liveId, at: Date.now() })
  }
  if (!isOwnerSuperAdmin(liveId, session?.phone_e164 || session?.phone)) {
    throw new ApiError(403, 'FORBIDDEN', 'Super Admin only. Organisers and affiliates cannot open this.')
  }
  const db = tryCreateAdminClient() ?? createDataClient()
  return { user, liveId, session, db }
}

export function adminDb(): SupabaseClient {
  return tryCreateAdminClient() ?? createDataClient()
}
