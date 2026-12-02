import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin/session'

export const runtime = 'nodejs'

export async function GET(request: Request) {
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

  const incidents = incidentsRes.data ?? []
  const events = eventsRes.data ?? []

  const openHigh = incidents.filter(
    (row) => row.status === 'open' && (row.severity === 'high' || row.severity === 'critical'),
  ).length

  return NextResponse.json({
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
}

export async function PATCH(request: Request) {
  const { db, user } = await requireAdmin()
  const body = (await request.json()) as {
    id?: string
    status?: 'open' | 'watching' | 'closed' | 'false_positive'
    notes?: string
  }

  if (!body.id || !body.status) {
    return NextResponse.json({ status: false, message: 'id and status required' }, { status: 400 })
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
    return NextResponse.json({ status: false, message: error.message }, { status: 500 })
  }

  return NextResponse.json({ incident: data })
}
