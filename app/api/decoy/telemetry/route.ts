import { NextResponse } from 'next/server'
import { rateLimit, clientIp } from '@/lib/api/rate-limit'
import { recordDecoyTelemetry, type DecoyEventType } from '@/lib/decoy/telemetry'

export const runtime = 'nodejs'

const ALLOWED: DecoyEventType[] = [
  'page_view',
  'login_attempt',
  'login_success_decoy',
  'dashboard_view',
  'nav_click',
  'action_click',
  'api_probe',
  'credential_spray',
  'session_start',
]

export async function POST(request: Request) {
  const ip = clientIp(request)
  const limit = rateLimit(`decoy:tel:${ip}`, 60, 60_000)
  if (!limit.ok) {
    return NextResponse.json({ ok: false, code: 'RATE_LIMITED' }, { status: 429 })
  }

  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    body = {}
  }

  const eventType = String(body.eventType || 'page_view') as DecoyEventType
  if (!ALLOWED.includes(eventType)) {
    return NextResponse.json({ ok: false, code: 'INVALID_EVENT' }, { status: 400 })
  }

  // Never echo secrets back; never accept privilege escalation fields.
  const result = await recordDecoyTelemetry({
    request,
    eventType,
    path: typeof body.path === 'string' ? body.path : null,
    method: typeof body.method === 'string' ? body.method : 'POST',
    sessionId: typeof body.sessionId === 'string' ? body.sessionId : null,
    username: typeof body.username === 'string' ? body.username : null,
    password: typeof body.password === 'string' ? body.password : null,
    meta: typeof body.meta === 'object' && body.meta && !Array.isArray(body.meta) ? (body.meta as Record<string, unknown>) : {},
  })

  return NextResponse.json({
    ok: true,
    riskScore: result.riskScore,
    severity: result.severity,
  })
}

export async function GET(request: Request) {
  // Scanners probing the telemetry endpoint — log and 404.
  const ip = clientIp(request)
  const limit = rateLimit(`decoy:tel:get:${ip}`, 20, 60_000)
  if (limit.ok) {
    await recordDecoyTelemetry({
      request,
      eventType: 'api_probe',
      path: '/api/decoy/telemetry',
      method: 'GET',
      meta: { probe: true },
    })
  }
  return NextResponse.json({ status: false, message: 'Not found', code: 'NOT_FOUND' }, { status: 404 })
}
