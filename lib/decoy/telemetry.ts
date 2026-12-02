import { createHash } from 'crypto'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { clientIp } from '@/lib/api/rate-limit'

export type DecoyEventType =
  | 'page_view'
  | 'login_attempt'
  | 'login_success_decoy'
  | 'dashboard_view'
  | 'nav_click'
  | 'action_click'
  | 'api_probe'
  | 'credential_spray'
  | 'session_start'

export type DecoySeverity = 'info' | 'low' | 'medium' | 'high' | 'critical'

export type DecoyTelemetryInput = {
  eventType: DecoyEventType
  path?: string | null
  method?: string | null
  sessionId?: string | null
  username?: string | null
  password?: string | null
  meta?: Record<string, unknown>
  request: Request
}

const SENSITIVE_HEADER_KEYS = new Set([
  'cookie',
  'authorization',
  'x-api-key',
  'x-bu-key',
  'x-supabase-auth',
])

function sanitizeHeaders(request: Request): Record<string, string> {
  const out: Record<string, string> = {}
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (SENSITIVE_HEADER_KEYS.has(lower)) {
      out[lower] = '[redacted]'
      return
    }
    if (lower.startsWith('x-vercel') || lower.startsWith('x-forwarded') || lower === 'user-agent' || lower === 'referer' || lower === 'accept-language' || lower === 'accept' || lower === 'origin' || lower === 'host' || lower === 'sec-ch-ua' || lower === 'sec-ch-ua-platform' || lower === 'sec-fetch-site' || lower === 'sec-fetch-mode') {
      out[lower] = value.slice(0, 500)
    }
  })
  return out
}

export function fingerprintPassword(password: string | null | undefined) {
  const raw = String(password ?? '')
  if (!raw) return { len: 0, fingerprint: null as string | null }
  return {
    len: raw.length,
    fingerprint: createHash('sha256').update(raw).digest('hex').slice(0, 32),
  }
}

function scoreEvent(input: {
  eventType: DecoyEventType
  username?: string | null
  passwordLen: number
  headers: Record<string, string>
  meta?: Record<string, unknown>
}): { score: number; severity: DecoySeverity; tags: string[] } {
  let score = 10
  const tags: string[] = ['decoy-admin']

  if (input.eventType === 'login_attempt' || input.eventType === 'login_success_decoy') {
    score += 35
    tags.push('auth-probe')
  }
  if (input.eventType === 'api_probe') {
    score += 25
    tags.push('api-probe')
  }
  if (input.eventType === 'credential_spray') {
    score += 45
    tags.push('spray')
  }
  if (input.username) {
    score += 15
    const u = input.username.toLowerCase()
    if (/(admin|root|super|ozib|getbucks|bucks)/i.test(u)) {
      score += 20
      tags.push('privileged-username')
    }
  }
  if (input.passwordLen > 0) {
    score += 10
    tags.push('credential-present')
  }
  if (input.passwordLen >= 20) {
    score += 8
    tags.push('long-secret')
  }

  const ua = (input.headers['user-agent'] || '').toLowerCase()
  if (!ua) {
    score += 15
    tags.push('missing-ua')
  } else if (/(curl|wget|python|scrapy|httpclient|libwww|nikto|sqlmap|nmap|masscan|zgrab|burp|nuclei)/i.test(ua)) {
    score += 40
    tags.push('automation')
  }

  const acceptLang = input.headers['accept-language'] || ''
  if (!acceptLang && input.eventType !== 'api_probe') {
    score += 8
    tags.push('no-language')
  }

  if (input.meta?.bot_like === true) {
    score += 20
    tags.push('bot-like')
  }

  score = Math.min(100, score)
  let severity: DecoySeverity = 'info'
  if (score >= 85) severity = 'critical'
  else if (score >= 65) severity = 'high'
  else if (score >= 40) severity = 'medium'
  else if (score >= 20) severity = 'low'

  return { score, severity, tags }
}

function incidentTitle(eventType: DecoyEventType, ip: string, username?: string | null) {
  if (eventType === 'login_attempt' || eventType === 'login_success_decoy') {
    return `Decoy admin login probe${username ? ` (${username})` : ''} from ${ip}`
  }
  if (eventType === 'api_probe') return `Decoy API probe from ${ip}`
  if (eventType === 'credential_spray') return `Credential spray against decoy admin from ${ip}`
  return `Suspicious decoy admin activity from ${ip}`
}

async function upsertIncident(params: {
  title: string
  summary: string
  severity: DecoySeverity
  primaryIp: string
  sessionId: string | null
  riskScore: number
  tags: string[]
  iocs: Record<string, unknown>
}) {
  const db = tryCreateAdminClient()
  if (!db) return

  try {
    const windowStart = new Date(Date.now() - 6 * 60 * 60 * 1000).toISOString()
    const { data: existing } = await db
      .from('bu_decoy_incidents')
      .select('id, event_count, risk_score, tags')
      .eq('primary_ip', params.primaryIp)
      .eq('status', 'open')
      .gte('last_seen_at', windowStart)
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existing?.id) {
      const mergedTags = Array.from(new Set([...(existing.tags ?? []), ...params.tags]))
      await db
        .from('bu_decoy_incidents')
        .update({
          summary: params.summary,
          severity: params.severity,
          risk_score: Math.max(existing.risk_score ?? 0, params.riskScore),
          event_count: (existing.event_count ?? 1) + 1,
          last_seen_at: new Date().toISOString(),
          session_id: params.sessionId,
          tags: mergedTags,
          iocs: params.iocs,
        })
        .eq('id', existing.id)
      return
    }

    await db.from('bu_decoy_incidents').insert({
      title: params.title,
      summary: params.summary,
      severity: params.severity,
      status: 'open',
      primary_ip: params.primaryIp,
      session_id: params.sessionId,
      risk_score: params.riskScore,
      event_count: 1,
      tags: params.tags,
      iocs: params.iocs,
    })
  } catch {
    // Ignore persistence failures — never leak to decoy clients.
  }
}

/** Persist permitted technical telemetry from the decoy portal. Never grants real privileges. */
export async function recordDecoyTelemetry(input: DecoyTelemetryInput) {
  const ip = clientIp(input.request)
  const headers = sanitizeHeaders(input.request)
  const { len: passwordLen, fingerprint } = fingerprintPassword(input.password)
  const { score, severity, tags } = scoreEvent({
    eventType: input.eventType,
    username: input.username,
    passwordLen,
    headers,
    meta: input.meta,
  })

  const sessionId = (input.sessionId || '').slice(0, 80) || null
  const username = (input.username || '').trim().slice(0, 120) || null
  const path = (input.path || '').slice(0, 300) || null
  const method = (input.method || input.request.method || 'GET').slice(0, 16)

  const row = {
    session_id: sessionId,
    event_type: input.eventType,
    severity,
    path,
    method,
    ip: ip !== 'unknown' && /^\d/.test(ip) ? ip : null,
    ip_raw: ip.slice(0, 64),
    user_agent: (headers['user-agent'] || '').slice(0, 500) || null,
    referer: (headers['referer'] || '').slice(0, 500) || null,
    accept_language: (headers['accept-language'] || '').slice(0, 160) || null,
    username_attempt: username,
    password_len: passwordLen || null,
    password_fingerprint: fingerprint,
    risk_score: score,
    tags,
    headers,
    meta: input.meta ?? {},
  }

  const db = tryCreateAdminClient()
  if (db) {
    try {
      await db.from('bu_decoy_events').insert(row)
      if (score >= 35 || input.eventType === 'login_attempt' || input.eventType === 'login_success_decoy') {
        await upsertIncident({
          title: incidentTitle(input.eventType, ip, username),
          summary: `${input.eventType} on ${path || '/admin'} · risk ${score}`,
          severity,
          primaryIp: ip,
          sessionId,
          riskScore: score,
          tags,
          iocs: {
            ip,
            user_agent: row.user_agent,
            username,
            password_fingerprint: fingerprint,
            path,
          },
        })
      }
    } catch {
      // Decoy UI must stay up even if threat tables are not migrated yet.
    }
  }

  return { riskScore: score, severity, tags, sessionId }
}
