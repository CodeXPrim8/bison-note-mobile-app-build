const KEY = 'bu_decoy_admin_session'

export type DecoySession = {
  id: string
  displayName: string
  role: string
  mfa: string
  issuedAt: string
}

export function readDecoySession(): DecoySession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DecoySession
    if (!parsed?.id) return null
    return parsed
  } catch {
    return null
  }
}

export function writeDecoySession(session: DecoySession) {
  sessionStorage.setItem(KEY, JSON.stringify(session))
}

export function clearDecoySession() {
  sessionStorage.removeItem(KEY)
}

export function ensureDecoySessionId() {
  const existing = readDecoySession()
  if (existing?.id) return existing.id
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`
  return id.slice(0, 32)
}
