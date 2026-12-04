import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    const { db } = await requireAdmin()
    const url = new URL(request.url)
    const status = url.searchParams.get('status') || 'open'
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 40)))

    let incidentsQuery = db
      .from('bu_decoy_incidents')
      .select('*')
      .order('last_seen_at', { ascending: false })
      .limit(limit)

    if (status !== 'all') {
      incidentsQuery = incidentsQuery.eq('status', status)
    }

    const eventsQuery = db
      .from('bu_decoy_events')
      .select(
        'id, session_id, event_type, severity, path, method, ip_raw, user_agent, username_attempt, password_len, risk_score, tags, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(60)

    const [incidentsRes, eventsRes] = await Promise.all([incidentsQuery, eventsQuery])

    if (incidentsRes.error) {
      throw new ApiError(
        incidentsRes.error.message.includes('does not exist')
          ? 'Threat tables missing. Run supabase/migrations/0042_decoy_threat_intel.sql in Supabase.'
          : incidentsRes.error.message,
        'THREAT_QUERY_FAILED',
        500,
      )
    }
    if (eventsRes.error) {
      throw new ApiError(
        eventsRes.error.message.includes('does not exist')
          ? 'Threat tables missing. Run supabase/migrations/0042_decoy_threat_intel.sql in Supabase.'
          : eventsRes.error.message,
        'THREAT_QUERY_FAILED',
        500,
      )
    }

    const incidents = incidentsRes.data ?? []
    const events = eventsRes.data ?? []

    const openHigh = incidents.filter(
      (row) => row.status === 'open' && (row.severity === 'high' || row.severity === 'critical'),
    ).length

    return successResponse({
      summary: {
        open_incidents: incidents.filter((row) => row.status === 'open').length,
        high_or_critical: openHigh,
        events_recent: events.length,
        avg_risk: events.length
          ? Math.round(events.reduce((sum, row) => sum + (row.risk_score ?? 0), 0) / events.length)
          : 0,
      },
      incidents,
      events,
    })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function PATCH(request: Request) {
  try {
    const { db, user } = await requireAdmin()
    const body = (await request.json()) as {
      id?: string
      status?: 'open' | 'watching' | 'closed' | 'false_positive'
      notes?: string
    }

    if (!body.id || !body.status) {
      throw new ApiError('id and status required', 'VALIDATION', 400)
    }

    const { data, error } = await db
      .from('bu_decoy_incidents')
      .update({
        status: body.status,
        notes: body.notes ?? null,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', body.id)
      .select('*')
      .maybeSingle()

    if (error) {
      throw new ApiError(error.message, 'THREAT_UPDATE_FAILED', 500)
    }

    return successResponse({ incident: data })
  } catch (error) {
    return handleRouteError(error)
  }
}
