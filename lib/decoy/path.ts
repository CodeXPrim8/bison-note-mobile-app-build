import { decodePathname } from '@/lib/admin/path'

/** Public honeypot URL — looks like a real admin console. */
export const DECOY_PUBLIC_PATH = '/admin'
export const DECOY_API_PUBLIC = '/api/decoy'

/** Internal App Router folder (never meant for the address bar). */
export const DECOY_APP_INTERNAL = '/decoy-admin'

export function isDecoyPublicAppPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === DECOY_PUBLIC_PATH || path.startsWith(`${DECOY_PUBLIC_PATH}/`)
}

export function isDecoyInternalAppPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === DECOY_APP_INTERNAL || path.startsWith(`${DECOY_APP_INTERNAL}/`)
}

export function isDecoyApiPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === DECOY_API_PUBLIC || path.startsWith(`${DECOY_API_PUBLIC}/`)
}

/** Map public `/admin/...` → internal `/decoy-admin/...` (keep query via Next rewrite). */
export function toInternalDecoyAppPath(pathname: string): string | null {
  const path = decodePathname(pathname)
  if (path === DECOY_PUBLIC_PATH) return DECOY_APP_INTERNAL
  if (path.startsWith(`${DECOY_PUBLIC_PATH}/`)) {
    return `${DECOY_APP_INTERNAL}${path.slice(DECOY_PUBLIC_PATH.length)}`
  }
  return null
}

export function decoyAppPath(subpath = ''): string {
  const clean = String(subpath || '')
    .replace(/^\/+/, '')
    .replace(/^admin\/?/i, '')
    .replace(/^decoy-admin\/?/i, '')
  return clean ? `${DECOY_PUBLIC_PATH}/${clean}` : DECOY_PUBLIC_PATH
}
