import { BU_CANONICAL_ORIGIN } from '@/lib/brand'
import { NextResponse, type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { rateLimit } from '@/lib/api/rate-limit'
import { isPublicApiPath, isPublicPagePath, safeNextPath } from '@/lib/auth/paths'
import {
  decodePathname,
  isLegacyAdminApiPath,
  isLegacyAdminAppPath,
  isLegacyUnicodeAdminApiPath,
  isLegacyUnicodeAdminAppPath,
  isPublicAdminApiPath,
  isPublicAdminAppPath,
  toAsciiAdminApiPath,
  toAsciiAdminAppPath,
  toInternalAdminApiPath,
  toInternalAdminAppPath,
} from '@/lib/admin/path'
import {
  isDecoyApiPath,
  isDecoyInternalAppPath,
  toInternalDecoyAppPath,
} from '@/lib/decoy/path'

function copyCookies(from: NextResponse, to: NextResponse) {
  from.cookies.getAll().forEach((cookie) => to.cookies.set(cookie))
  return to
}

function loginRedirect(request: NextRequest, sessionResponse: NextResponse) {
  const url = request.nextUrl.clone()
  const next = `${decodePathname(request.nextUrl.pathname)}${request.nextUrl.search}`
  url.pathname = '/login'
  url.search = ''
  url.searchParams.set('next', safeNextPath(next))
  return copyCookies(sessionResponse, NextResponse.redirect(url))
}

export async function middleware(request: NextRequest) {
  const host = request.headers.get('host')?.split(':')[0] ?? ''
  if (/bu-app\.vercel\.app$/i.test(host)) {
    const url = new URL(request.url)
    url.protocol = 'https:'
    url.host = new URL(BU_CANONICAL_ORIGIN).host
    url.port = ''
    return NextResponse.redirect(url, 308)
  }

  const { pathname } = request.nextUrl
  const { response, user } = await updateSession(request)

  // Public /admin is a decoy honeypot (never the real Super Admin console).
  if (isLegacyAdminAppPath(pathname)) {
    const internal = toInternalDecoyAppPath(pathname)
    if (!internal) return response
    const url = request.nextUrl.clone()
    url.pathname = internal
    return copyCookies(response, NextResponse.rewrite(url))
  }
  // Hide internal decoy filesystem path from direct browsing.
  if (isDecoyInternalAppPath(pathname)) {
    return NextResponse.json({ status: false, message: 'Not found', code: 'NOT_FOUND' }, { status: 404 })
  }
  // Real admin APIs stay obscured — only /api/OziB rewrites into them.
  if (isLegacyAdminApiPath(pathname)) {
    return NextResponse.json({ status: false, message: 'Not found', code: 'NOT_FOUND' }, { status: 404 })
  }
  // Decoy telemetry/auth APIs are intentionally public (rate-limited in handlers).
  if (isDecoyApiPath(pathname)) {
    return response
  }

  // Old Unicode admin URLs → ASCII /OziB so the address bar never shows %C9%83.
  if (isLegacyUnicodeAdminAppPath(pathname)) {
    const ascii = toAsciiAdminAppPath(pathname)
    if (ascii) {
      const url = request.nextUrl.clone()
      url.pathname = ascii
      return copyCookies(response, NextResponse.redirect(url, 308))
    }
  }
  if (isLegacyUnicodeAdminApiPath(pathname)) {
    const ascii = toAsciiAdminApiPath(pathname)
    if (ascii) {
      const url = request.nextUrl.clone()
      url.pathname = ascii
      return copyCookies(response, NextResponse.redirect(url, 308))
    }
  }

  // Public Super Admin path → internal /admin (auth still required).
  if (isPublicAdminApiPath(pathname)) {
    if (!user) {
      return NextResponse.json(
        { status: false, message: 'Sign in required', code: 'UNAUTHORIZED' },
        { status: 401 },
      )
    }
    const internal = toInternalAdminApiPath(pathname)
    if (!internal) return response
    const url = request.nextUrl.clone()
    url.pathname = internal
    return copyCookies(response, NextResponse.rewrite(url))
  }
  if (isPublicAdminAppPath(pathname)) {
    if (!user) return loginRedirect(request, response)
    const internal = toInternalAdminAppPath(pathname)
    if (!internal) return response
    const url = request.nextUrl.clone()
    url.pathname = internal
    return copyCookies(response, NextResponse.rewrite(url))
  }

  if (pathname.startsWith('/api/v1/gateway')) {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    const keyHint = request.headers.get('authorization')?.slice(0, 24) ?? ip
    const limit = pathname.includes('/tickets/initialize') ? 10 : 100
    const windowKey = pathname.includes('/tickets/initialize') ? `init:${ip}` : `gw:${keyHint}`
    const result = rateLimit(windowKey, limit, 60_000)
    if (!result.ok) {
      return NextResponse.json(
        { status: false, message: 'Rate limit exceeded', code: 'RATE_LIMITED' },
        { status: 429, headers: { 'Retry-After': String(result.retryAfterSec) } },
      )
    }

    const isRegister = pathname === '/api/v1/gateway/merchants/register'
    const isCheckout = pathname.startsWith('/api/v1/gateway/checkout')
    if (request.method !== 'OPTIONS' && !isRegister && !request.headers.get('authorization') && !request.headers.get('x-bu-key')) {
      return NextResponse.json(
        { status: false, message: isCheckout ? 'Missing Bearer public_key' : 'Missing Bearer secret_key', code: 'UNAUTHORIZED' },
        { status: 401 },
      )
    }
  }

  if (pathname.startsWith('/api/')) {
    if (request.method === 'OPTIONS' || isPublicApiPath(pathname, request.method)) {
      return response
    }
    if (!user) {
      return NextResponse.json(
        { status: false, message: 'Sign in required', code: 'UNAUTHORIZED' },
        { status: 401 },
      )
    }
    return response
  }

  // Signed-in users skip the login form, except PIN recovery. The lock screen
  // links here while the session is still valid, so bouncing them back to /app
  // made Forgot PIN reload the keypad.
  if (pathname === '/login' && user && request.nextUrl.searchParams.get('forgot') !== '1') {
    const next = safeNextPath(request.nextUrl.searchParams.get('next'))
    const url = request.nextUrl.clone()
    url.pathname = next
    url.search = ''
    return copyCookies(response, NextResponse.redirect(url))
  }

  if (!isPublicPagePath(pathname) && !user) {
    return loginRedirect(request, response)
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|favicon-32.png|favicon-48.png|widget/|sw.js|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
