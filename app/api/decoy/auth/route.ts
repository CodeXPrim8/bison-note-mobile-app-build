import { NextResponse } from 'next/server'
import { rateLimit, clientIp } from '@/lib/api/rate-limit'
import { recordDecoyTelemetry } from '@/lib/decoy/telemetry'
import { randomBytes } from 'crypto'

export const runtime = 'nodejs'

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Fake admin auth — always admits into the decoy session after a realistic delay.
 * Does not touch Super Admin credentials, sessions, or platform controls.
 */
export async function POST(request: Request) {
  const ip = clientIp(request)
  const limit = rateLimit(`decoy:auth:${ip}`, 20, 60_000)
  if (!limit.ok) {
    return NextResponse.json(
      { status: false, message: 'Too many attempts. Try again later.', code: 'RATE_LIMITED' },
      { status: 429 },
    )
  }

  let body: Record<string, unknown> = {}
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    body = {}
  }

  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const sessionId =
    typeof body.sessionId === 'string' && body.sessionId.length > 8
      ? body.sessionId.slice(0, 80)
      : randomBytes(16).toString('hex')

  await recordDecoyTelemetry({
    request,
    eventType: 'login_attempt',
    path: '/admin',
    method: 'POST',
    sessionId,
    username,
    password,
    meta: {
      channel: 'decoy-admin-login',
      has_username: Boolean(username),
      has_password: Boolean(password),
    },
  })

  // Artificial latency — resembles MFA / directory lookup.
  await delay(900 + Math.floor(Math.random() * 700))

  if (!username || !password) {
    return NextResponse.json(
      { status: false, message: 'Enter your admin email and password.', code: 'VALIDATION' },
      { status: 400 },
    )
  }

  await recordDecoyTelemetry({
    request,
    eventType: 'login_success_decoy',
    path: '/admin',
    method: 'POST',
    sessionId,
    username,
    meta: { decoy_session: true },
  })

  return NextResponse.json({
    status: true,
    message: 'Authenticated',
    session: {
      id: sessionId,
      displayName: username.split('@')[0] || 'Admin',
      role: 'platform_admin',
      mfa: 'verified',
      issuedAt: new Date().toISOString(),
    },
  })
}
