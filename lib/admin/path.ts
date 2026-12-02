/** Public Super Admin URL — ASCII only so browsers never show %C9%83. */
export const ADMIN_APP_PATH = '/OziB'
export const ADMIN_API_PUBLIC = '/api/OziB'

/** Older Unicode path still accepted, then sent to the ASCII URL. */
export const ADMIN_APP_PATH_LEGACY = '/OziɃ'
export const ADMIN_API_PUBLIC_LEGACY = '/api/OziɃ'

/**
 * Internal App Router / API folders for the real Super Admin.
 * Public `/admin` is the decoy honeypot (rewritten to `/decoy-admin`).
 * Real console is only reached via `/OziB` → rewrite to these internals.
 */
export const ADMIN_APP_INTERNAL = '/admin'
export const ADMIN_API_INTERNAL = '/api/admin'

export function decodePathname(pathname: string) {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return pathname
  }
}

function stripPrefix(path: string, prefix: string) {
  return path.slice(prefix.length)
}

export function adminAppPath(subpath = ''): string {
  const clean = String(subpath || '')
    .replace(/^\/+/, '')
    .replace(/^admin\/?/i, '')
  return clean ? `${ADMIN_APP_PATH}/${clean}` : ADMIN_APP_PATH
}

export function isPublicAdminAppPath(pathname: string) {
  const path = decodePathname(pathname)
  return (
    path === ADMIN_APP_PATH ||
    path.startsWith(`${ADMIN_APP_PATH}/`) ||
    path === ADMIN_APP_PATH_LEGACY ||
    path.startsWith(`${ADMIN_APP_PATH_LEGACY}/`)
  )
}

export function isLegacyUnicodeAdminAppPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === ADMIN_APP_PATH_LEGACY || path.startsWith(`${ADMIN_APP_PATH_LEGACY}/`)
}

export function isLegacyAdminAppPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === ADMIN_APP_INTERNAL || path.startsWith(`${ADMIN_APP_INTERNAL}/`)
}

export function isPublicAdminApiPath(pathname: string) {
  const path = decodePathname(pathname)
  return (
    path === ADMIN_API_PUBLIC ||
    path.startsWith(`${ADMIN_API_PUBLIC}/`) ||
    path === ADMIN_API_PUBLIC_LEGACY ||
    path.startsWith(`${ADMIN_API_PUBLIC_LEGACY}/`)
  )
}

export function isLegacyUnicodeAdminApiPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === ADMIN_API_PUBLIC_LEGACY || path.startsWith(`${ADMIN_API_PUBLIC_LEGACY}/`)
}

export function isLegacyAdminApiPath(pathname: string) {
  const path = decodePathname(pathname)
  return path === ADMIN_API_INTERNAL || path.startsWith(`${ADMIN_API_INTERNAL}/`)
}

/** Map old Unicode admin URL → current ASCII URL (keep query string). */
export function toAsciiAdminAppPath(pathname: string): string | null {
  const path = decodePathname(pathname)
  if (path === ADMIN_APP_PATH_LEGACY) return ADMIN_APP_PATH
  if (path.startsWith(`${ADMIN_APP_PATH_LEGACY}/`)) {
    return `${ADMIN_APP_PATH}${stripPrefix(path, ADMIN_APP_PATH_LEGACY)}`
  }
  return null
}

export function toAsciiAdminApiPath(pathname: string): string | null {
  const path = decodePathname(pathname)
  if (path === ADMIN_API_PUBLIC_LEGACY) return ADMIN_API_PUBLIC
  if (path.startsWith(`${ADMIN_API_PUBLIC_LEGACY}/`)) {
    return `${ADMIN_API_PUBLIC}${stripPrefix(path, ADMIN_API_PUBLIC_LEGACY)}`
  }
  return null
}

export function toInternalAdminAppPath(pathname: string): string | null {
  const path = decodePathname(pathname)
  if (path === ADMIN_APP_PATH || path === ADMIN_APP_PATH_LEGACY) return ADMIN_APP_INTERNAL
  if (path.startsWith(`${ADMIN_APP_PATH}/`)) {
    return `${ADMIN_APP_INTERNAL}${stripPrefix(path, ADMIN_APP_PATH)}`
  }
  if (path.startsWith(`${ADMIN_APP_PATH_LEGACY}/`)) {
    return `${ADMIN_APP_INTERNAL}${stripPrefix(path, ADMIN_APP_PATH_LEGACY)}`
  }
  return null
}

export function toInternalAdminApiPath(pathname: string): string | null {
  const path = decodePathname(pathname)
  if (path === ADMIN_API_PUBLIC || path === ADMIN_API_PUBLIC_LEGACY) return ADMIN_API_INTERNAL
  if (path.startsWith(`${ADMIN_API_PUBLIC}/`)) {
    return `${ADMIN_API_INTERNAL}${stripPrefix(path, ADMIN_API_PUBLIC)}`
  }
  if (path.startsWith(`${ADMIN_API_PUBLIC_LEGACY}/`)) {
    return `${ADMIN_API_INTERNAL}${stripPrefix(path, ADMIN_API_PUBLIC_LEGACY)}`
  }
  return null
}

/** Map internal `/api/admin/...` calls to the public obscured API path. */
export function toPublicAdminApiPath(path: string) {
  if (path.startsWith(ADMIN_API_INTERNAL)) {
    return `${ADMIN_API_PUBLIC}${path.slice(ADMIN_API_INTERNAL.length)}`
  }
  return path
}
