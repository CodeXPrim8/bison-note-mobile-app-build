import { z } from 'zod'
import { ApiError, handleRouteError, successResponse } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { readBuSession } from '@/lib/auth/bu-session'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { createDataClient } from '@/lib/supabase/data'

const joinSchema = z.object({
  source: z.string().max(64).optional(),
})

async function liveUserContext() {
  const user = await requireUser()
  const session = await readBuSession()
  const phone = session?.phone_e164 || session?.phone || user.phone || null
  const liveId =
    (await resolveLiveCelebrantId({
      id: user.id,
      email: user.email,
      phone,
    })) || user.id
  return { userId: liveId, email: user.email || null, phone }
}

function isMissingTable(error: unknown) {
  const message = error instanceof Error ? error.message : String(error || '')
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: string }).code || '') : ''
  return code === '42P01' || /bu_card_waitlist|does not exist|relation/i.test(message)
}

export async function GET() {
  try {
    const { userId } = await liveUserContext()
    const db = tryCreateAdminClient() ?? createDataClient()
    const { data, error } = await db
      .from('bu_card_waitlist')
      .select('user_id, source, created_at, contact_phone, contact_email, display_name')
      .eq('user_id', userId)
      .maybeSingle()
    if (error) {
      if (isMissingTable(error)) {
        return successResponse({ joined: false, created_at: null, setup_required: true })
      }
      throw error
    }
    return successResponse({
      joined: Boolean(data?.user_id),
      source: data?.source ?? null,
      created_at: data?.created_at ?? null,
    })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const { userId, email, phone } = await liveUserContext()
    const body = joinSchema.parse(await request.json().catch(() => ({})))
    const source = body.source?.trim() || 'app'
    const db = tryCreateAdminClient()
    if (!db) {
      throw new ApiError(503, 'WAITLIST_UNAVAILABLE', 'Card waitlist is temporarily unavailable. Try again shortly.')
    }

    let displayName: string | null = null
    const { data: profile } = await db
      .from('profiles')
      .select('display_name, email, phone_e164')
      .eq('id', userId)
      .maybeSingle()
    if (profile) {
      displayName = typeof profile.display_name === 'string' ? profile.display_name : null
    }
    const contactPhone =
      phone || (typeof profile?.phone_e164 === 'string' ? profile.phone_e164 : null) || null
    const contactEmail =
      email || (typeof profile?.email === 'string' ? profile.email : null) || null

    const payload = {
      user_id: userId,
      source,
      contact_phone: contactPhone,
      contact_email: contactEmail,
      display_name: displayName,
    }

    const { data, error } = await db
      .from('bu_card_waitlist')
      .upsert(payload, { onConflict: 'user_id' })
      .select('user_id, source, created_at')
      .maybeSingle()

    if (error) {
      if (isMissingTable(error)) {
        throw new ApiError(
          503,
          'WAITLIST_SETUP',
          'Card waitlist is not set up yet. Run migration 0038_card_waitlist.sql (and 0043) in Supabase.',
        )
      }
      // Older schema without contact columns — retry with core fields only.
      if (/contact_phone|contact_email|display_name|column/i.test(error.message || '')) {
        const retry = await db
          .from('bu_card_waitlist')
          .upsert({ user_id: userId, source }, { onConflict: 'user_id' })
          .select('user_id, source, created_at')
          .maybeSingle()
        if (retry.error) throw retry.error
        return successResponse(
          {
            joined: true,
            source: retry.data?.source ?? source,
            created_at: retry.data?.created_at ?? new Date().toISOString(),
          },
          'You’re on the list — we’ll notify you when Ƀucks Card launches',
        )
      }
      throw error
    }

    return successResponse(
      {
        joined: true,
        source: data?.source ?? source,
        created_at: data?.created_at ?? new Date().toISOString(),
      },
      'You’re on the list — we’ll notify you when Ƀucks Card launches',
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
