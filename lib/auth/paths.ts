/** Paths anyone can open without a ɃU session. Everything else requires login. */
export function isPublicPagePath(pathname: string): boolean {
  if (pathname === '/') return true
  if (pathname === '/login') return true
  // Decoy honeypot console — must be reachable without a real ɃU session.
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return true
  if (pathname === '/events' || pathname.startsWith('/events/')) return true
  if (pathname.startsWith('/checkout')) return true
  if (pathname.startsWith('/pay')) return true
  if (pathname.startsWith('/t/')) return true
  if (pathname === '/gateway') return true
  if (pathname === '/gateway/docs') return true
  if (pathname === '/privacy') return true
  if (pathname === '/privacy-policy') return true
  if (pathname === '/delete-account') return true
  if (pathname === '/account-deletion') return true
  if (pathname === '/terms') return true
  if (pathname === '/terms-of-service') return true
  if (pathname.startsWith('/g/')) return true
  if (pathname.startsWith('/preview')) return true
  if (
    pathname === '/icon' ||
    pathname === '/apple-icon' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname.startsWith('/icon') ||
    pathname.startsWith('/apple-icon') ||
    pathname.startsWith('/opengraph-image') ||
    pathname.startsWith('/twitter-image')
  ) {
    return true
  }
  return false
}

export function isPublicApiPath(pathname: string, method: string): boolean {
  if (pathname.startsWith('/api/auth/')) return true
  if (pathname.startsWith('/api/webhooks/')) return true
  if (pathname.startsWith('/api/cron/')) return true
  if (pathname.startsWith('/api/decoy/')) return true
  if (pathname.startsWith('/api/v1/gateway')) return true
  if (pathname === '/api/me' && method === 'GET') return true
  if (pathname === '/api/events' && method === 'GET') return true
  if (pathname.startsWith('/api/events/slug/') && method === 'GET') return true
  if (pathname === '/api/tickets/quote' && method === 'POST') return true
  if (pathname.startsWith('/api/tickets/verify/') && method === 'GET') return true
  // In-app venue directions (geocode + driving route). GET only.
  if (pathname.startsWith('/api/maps/') && method === 'GET') return true
  return false
}

/** Block open-redirects after login. */
export function safeNextPath(next: string | null | undefined, fallback = '/app'): string {
  if (!next) return fallback
  let path = next
  try {
    // Undo accidental double-encoding from unicode paths in query strings.
    path = decodeURIComponent(path)
  } catch {
    // keep raw
  }
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) {
    return fallback
  }
  return path
}
