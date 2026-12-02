'use client'

import { ensureDecoySessionId, readDecoySession } from '@/components/decoy/session'

type Payload = {
  eventType: string
  path?: string
  method?: string
  username?: string
  password?: string
  meta?: Record<string, unknown>
}

export async function reportDecoyEvent(payload: Payload) {
  try {
    const session = readDecoySession()
    await fetch('/api/decoy/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        sessionId: session?.id || ensureDecoySessionId(),
        path: payload.path || (typeof window !== 'undefined' ? window.location.pathname : '/admin'),
      }),
      keepalive: true,
    })
  } catch {
    // Honeypot telemetry must never break the decoy UI.
  }
}
