/**
 * Soft app lock while the login session (bu_session) stays valid.
 * Away under APP_LOCK_GRACE_MS (1 min) → skip PIN; longer (or cold start) → unlock gate.
 * Leaving /app for the website stamps away-time; return within grace keeps the wallet open.
 */

import { clearAppUnlocked, isAppUnlocked } from '@/lib/auth/biometric'

export const APP_LOCK_GRACE_MS = 60_000
export const APP_BACKGROUND_AT_KEY = 'bu_app_background_at'

function isBrowser() {
  return typeof window !== 'undefined'
}

export function markAppBackgrounded(at = Date.now()) {
  if (!isBrowser()) return
  try {
    window.localStorage.setItem(APP_BACKGROUND_AT_KEY, String(at))
  } catch {
    // ignore quota / private mode
  }
}

export function clearAppBackgrounded() {
  if (!isBrowser()) return
  try {
    window.localStorage.removeItem(APP_BACKGROUND_AT_KEY)
  } catch {
    // ignore
  }
}

export function readAppBackgroundedAt(): number | null {
  if (!isBrowser()) return null
  try {
    const raw = window.localStorage.getItem(APP_BACKGROUND_AT_KEY)
    if (!raw) return null
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

/** True when the unlock gate should show (cold start, or away ≥ grace). */
export function shouldRequireUnlock(): boolean {
  if (!isAppUnlocked()) return true
  const backgroundAt = readAppBackgroundedAt()
  if (backgroundAt == null) return false
  return Date.now() - backgroundAt >= APP_LOCK_GRACE_MS
}

/**
 * Apply resume / focus policy. Clears unlock when grace expired.
 * Returns whether the UI should show the lock gate.
 */
export function applyResumeLockPolicy(): boolean {
  if (!shouldRequireUnlock()) {
    clearAppBackgrounded()
    return false
  }
  clearAppUnlocked()
  clearAppBackgrounded()
  return true
}

export function isWalletAppPath(pathname: string) {
  return pathname === '/app' || pathname.startsWith('/app/')
}

/**
 * Leaving the wallet for the website (or any other route) starts the away timer.
 * Returning within APP_LOCK_GRACE_MS keeps the unlocked session; after that, PIN again.
 * Do not refresh the stamp on later website navigations — clock starts when leaving /app.
 */
export function lockWalletAfterLeavingApp(pathname: string) {
  if (isWalletAppPath(pathname)) return
  if (readAppBackgroundedAt() != null) return
  markAppBackgrounded()
}
