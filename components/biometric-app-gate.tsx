'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Lock, ScanFace } from 'lucide-react'
import {
  applyResumeLockPolicy,
  markAppBackgrounded,
} from '@/lib/auth/app-lock'
import {
  getBiometricAvailability,
  isAppUnlocked,
  isFaceUnlockPreferred,
  loadBiometricCredentials,
  markAppUnlocked,
  type BiometricAvailability,
} from '@/lib/auth/biometric'
import { PinPadModal } from '@/components/pin-pad-modal'

/**
 * Soft app lock while the login session stays valid.
 * Away under 60s on /app → skip; website visit, cold start, or longer away → PIN.
 */
export function BiometricAppGate({ children }: { children: React.ReactNode }) {
  // null = evaluating (avoid flashing wallet before unlock on cold start)
  const [locked, setLocked] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinSheetKey, setPinSheetKey] = useState(0)
  const [pinError, setPinError] = useState<string | null>(null)
  const [hint, setHint] = useState<string | null>(null)
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null)
  const [facePreferred, setFacePreferred] = useState(false)
  const autoPromptedRef = useRef(false)

  function openPinPad() {
    setPinError(null)
    setHint(null)
    setPinSheetKey((n) => n + 1)
    setPinOpen(true)
  }

  const evaluate = useCallback(async () => {
    const needsLock = applyResumeLockPolicy()
    if (!needsLock && isAppUnlocked()) {
      setLocked(false)
      setPinOpen(false)
      return
    }

    const preferFace = isFaceUnlockPreferred()
    setFacePreferred(preferFace)

    if (preferFace) {
      const avail = await getBiometricAvailability()
      setAvailability(avail)
    } else {
      setAvailability(null)
    }

    if (isAppUnlocked()) {
      setLocked(false)
      return
    }

    setLocked(true)
  }, [])

  useEffect(() => {
    void evaluate()
  }, [evaluate])

  useEffect(() => {
    let removeNative: (() => void) | undefined
    let cancelled = false

    const onHidden = () => {
      markAppBackgrounded()
    }

    const onVisible = () => {
      void evaluate()
    }

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') onHidden()
      else onVisible()
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onHidden)
    window.addEventListener('pageshow', onVisible)

    void (async () => {
      try {
        const core = await import('@capacitor/core')
        if (!core.Capacitor.isNativePlatform()) return
        const { App } = await import('@capacitor/app')
        const handle = await App.addListener('appStateChange', ({ isActive }) => {
          if (!isActive) {
            markAppBackgrounded()
            return
          }
          void evaluate()
        })
        if (cancelled) {
          void handle.remove()
          return
        }
        removeNative = () => {
          void handle.remove()
        }
      } catch {
        // Browser / plugin missing — visibility listeners still cover web/PWA.
      }
    })()

    return () => {
      cancelled = true
      removeNative?.()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onHidden)
      window.removeEventListener('pageshow', onVisible)
    }
  }, [evaluate])

  async function unlockWithFace() {
    setBusy(true)
    setHint(null)
    const result = await loadBiometricCredentials('Unlock Ƀucks')
    setBusy(false)
    if (result.ok) {
      markAppUnlocked()
      setLocked(false)
      setPinOpen(false)
      setPinError(null)
      return
    }
    if (!result.cancelled) setHint(result.message || 'Use your PIN to continue.')
    openPinPad()
  }

  async function unlockWithPin(pin: string) {
    if (!/^\d{4,6}$/.test(pin)) {
      setPinError('Enter your 4–6 digit PIN.')
      return
    }
    setBusy(true)
    setPinError(null)
    try {
      const res = await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      })
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string }
      if (!res.ok) {
        setPinError(json.message || 'Incorrect PIN.')
        return
      }
      markAppUnlocked()
      setLocked(false)
      setPinOpen(false)
    } catch {
      setPinError('Could not unlock. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (locked !== true) {
      autoPromptedRef.current = false
      return
    }
    if (autoPromptedRef.current) return
    autoPromptedRef.current = true

    const preferFace = isFaceUnlockPreferred()
    setFacePreferred(preferFace)

    void (async () => {
      if (preferFace) {
        const avail = await getBiometricAvailability()
        setAvailability(avail)
        if (avail.available && avail.native) {
          await unlockWithFace()
          return
        }
      }
      openPinPad()
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked])

  if (locked === null) {
    return (
      <div className="fixed inset-0 z-[90] bg-[color:var(--bu-navy-deep,#07101f)]" aria-hidden />
    )
  }

  if (!locked) return <>{children}</>

  const label = availability?.label || 'Face unlock'
  const showFaceActions = facePreferred && Boolean(availability?.available && availability?.native)

  return (
    <>
      <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[color:var(--bu-navy-deep,#07101f)] px-6 text-white">
        <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-white/10">
          {showFaceActions ? <ScanFace className="h-8 w-8" /> : <Lock className="h-8 w-8" />}
        </div>
        <h2 className="mt-5 text-xl font-bold tracking-tight">Unlock Ƀucks</h2>
        {showFaceActions ? (
          <p className="mt-2 max-w-xs text-center text-sm text-white/70">
            Use {label.toLowerCase()}, or your PIN if it misses.
          </p>
        ) : null}
        {hint ? <p className="mt-3 max-w-xs text-center text-sm text-amber-200">{hint}</p> : null}
        <div className="mt-8 flex w-full max-w-xs flex-col gap-3">
          {showFaceActions ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void unlockWithFace()}
                className="bu-press rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? 'Checking…' : `Try ${label}`}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={openPinPad}
                className="bu-press rounded-full border border-white/25 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                Use PIN instead
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={openPinPad}
              className="bu-press rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              Enter PIN
            </button>
          )}
        </div>
      </div>
      <PinPadModal
        key={pinSheetKey}
        open={pinOpen}
        tipKind="unlock"
        title="Unlock Ƀucks"
        busy={busy}
        error={pinError}
        onClose={() => {
          // Soft lock — keep the gate; only dismiss the pad when not busy.
          if (!busy) setPinOpen(false)
        }}
        onSubmit={(pin) => void unlockWithPin(pin)}
        biometric={false}
      />
    </>
  )
}
