'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  CircleHelp,
  Delete,
  Eye,
  Lock,
  ScanFace,
  ScanSearch,
  ShieldCheck,
  UserRoundCheck,
  X,
} from 'lucide-react'
import {
  getBiometricAvailability,
  isFaceUnlockPreferred,
  loadBiometricCredentials,
  type BiometricAvailability,
} from '@/lib/auth/biometric'
import { pickPinSecurityTip, type PinTipIcon, type PinTipKind } from '@/lib/auth/pin-tips'
import { BankLogo } from '@/components/bank-logo'
import { NetworkLogo } from '@/components/network-logo'
import { giftCardTheme, type GiftCardBrandId } from '@/lib/vtu/gift-cards'
import { SeasonAtmosphere } from '@/components/season/season-atmosphere'
import {
  resolveSeasonalGreeting,
  seasonalSlogan,
  type SeasonalGreeting,
} from '@/lib/seasonal-greeting'

type PinKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '' | 'del'

const DIGITS: Array<'0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'> = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '0',
]

/** Same 3×4 grid shape; only digit slots are scrambled. Bottom-left stays empty, delete stays put. */
function scramblePinKeys(): PinKey[] {
  const digits = [...DIGITS]
  for (let i = digits.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = digits[i]
    digits[i] = digits[j]
    digits[j] = tmp
  }
  return [...digits.slice(0, 9), '', digits[9], 'del']
}

function TipIcon({ name }: { name: PinTipIcon }) {
  const className = 'h-4 w-4'
  if (name === 'eye') return <Eye className={className} />
  if (name === 'lock') return <Lock className={className} />
  if (name === 'shield') return <ShieldCheck className={className} />
  if (name === 'userCheck') return <UserRoundCheck className={className} />
  if (name === 'scan') return <ScanSearch className={className} />
  return <AlertTriangle className={className} />
}

export type PinTransactionDetails = {
  amount: string
  amountHint?: string
  recipient: string
  destination?: string
  note?: string
  bankCode?: string
  bankName?: string
  accountNumber?: string
  handle?: string
  /** VTU network id — shows carrier logo instead of letter avatar. */
  networkId?: string
  /** Gift-card brand — Netflix-style review chrome. */
  giftBrandId?: GiftCardBrandId
  giftBrandLogo?: string
}

function prettyPersonName(raw: string) {
  const value = raw.trim()
  if (!value) return value
  const letters = value.replace(/[^A-Za-z]/g, '')
  if (letters && (letters === letters.toUpperCase() || letters === letters.toLowerCase())) {
    return value
      .toLowerCase()
      .replace(/\b([a-z])/g, (char) => char.toUpperCase())
  }
  return value
}

function formatAccountReview(account?: string) {
  const digits = String(account || '').replace(/\D/g, '')
  if (digits.length === 10) return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  if (digits.length > 0) return digits
  return account?.trim() || ''
}

export function PinPadModal({
  open,
  title,
  subtitle = '',
  details,
  tipKind = 'transaction',
  busy = false,
  error = null,
  onClose,
  onSubmit,
  biometric = true,
  forgotHref = '/login?forgot=1',
}: {
  open: boolean
  /** Optional small label under the brand (defaults from tipKind). */
  title?: string
  subtitle?: string
  /** Transfer recap — shown instead of login greeting / security tips. */
  details?: PinTransactionDetails | null
  /** Unlock tips for app lock; transaction recap for sends / pays. */
  tipKind?: PinTipKind
  busy?: boolean
  error?: string | null
  onClose: () => void
  onSubmit: (pin: string) => void | Promise<void>
  /** Offer face / fingerprint when enabled (default true). */
  biometric?: boolean
  /** Forgot PIN destination. Pass null to hide the link. */
  forgotHref?: string | null
}) {
  const [pin, setPin] = useState('')
  const [shake, setShake] = useState(false)
  const [faceBusy, setFaceBusy] = useState(false)
  const [faceHint, setFaceHint] = useState<string | null>(null)
  const [availability, setAvailability] = useState<BiometricAvailability | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pressedKey, setPressedKey] = useState<string | null>(null)
  const [keys, setKeys] = useState<PinKey[]>(() => scramblePinKeys())
  const [tipSalt, setTipSalt] = useState(0)
  const [greeting, setGreeting] = useState<SeasonalGreeting>(() => resolveSeasonalGreeting())
  const [sloganOffset, setSloganOffset] = useState(0)
  const [sloganFade, setSloganFade] = useState(true)
  const [mounted, setMounted] = useState(false)
  const submittingRef = useRef(false)

  const tip = useMemo(() => pickPinSecurityTip(tipKind, tipSalt || 1), [tipKind, tipSalt])
  const heading =
    title || (tipKind === 'unlock' ? 'Unlock Ƀucks' : 'Confirm with PIN')
  const isUnlock = tipKind === 'unlock'
  const slogan = useMemo(
    () => seasonalSlogan(greeting, new Date(), sloganOffset),
    [greeting, sloganOffset],
  )

  useEffect(() => {
    if (!open) {
      setPin('')
      setShake(false)
      setFaceBusy(false)
      setFaceHint(null)
      setSubmitting(false)
      setPressedKey(null)
      submittingRef.current = false
      return
    }
    setKeys(scramblePinKeys())
    setTipSalt(Date.now())
    setGreeting(resolveSeasonalGreeting())
    setSloganOffset(0)
    if (!biometric || !isFaceUnlockPreferred()) {
      setAvailability(null)
      return
    }
    let cancelled = false
    void getBiometricAvailability().then((result) => {
      if (!cancelled) setAvailability(result)
    })
    return () => {
      cancelled = true
    }
  }, [open, biometric])

  useEffect(() => {
    if (!open || !isUnlock) return
    const id = window.setInterval(() => {
      setSloganFade(false)
      window.setTimeout(() => {
        setSloganOffset((n) => n + 1)
        setSloganFade(true)
      }, 260)
    }, 3400)
    return () => window.clearInterval(id)
  }, [open, greeting.id, isUnlock])

  useEffect(() => {
    if (!error) return
    submittingRef.current = false
    setSubmitting(false)
    setShake(true)
    setPin('')
    const timer = window.setTimeout(() => setShake(false), 420)
    return () => window.clearTimeout(timer)
  }, [error])

  useEffect(() => {
    if (!busy) {
      submittingRef.current = false
      setSubmitting(false)
    }
  }, [busy])

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!open || !mounted) return null

  const showFace = Boolean(biometric && isFaceUnlockPreferred() && availability?.available)
  const locked = busy || faceBusy || submitting
  const canConfirm = pin.replace(/\D/g, '').length >= 4 && pin.replace(/\D/g, '').length <= 6

  async function submitNow(nextPin: string) {
    const clean = nextPin.replace(/\D/g, '')
    if (clean.length < 4 || clean.length > 6) return
    if (busy || faceBusy || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    try {
      await onSubmit(clean)
    } catch {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  function press(key: PinKey) {
    if (busy || faceBusy || submittingRef.current) return
    if (key === '') return
    setPressedKey(key)
    window.setTimeout(() => setPressedKey((current) => (current === key ? null : current)), 140)
    if (key === 'del') {
      setPin((value) => value.slice(0, -1))
      return
    }
    setPin((value) => (value.length >= 6 ? value : `${value}${key}`))
  }

  async function unlockWithFace() {
    if (busy || faceBusy || submittingRef.current) return
    setFaceBusy(true)
    setFaceHint(null)
    const result = await loadBiometricCredentials(
      tipKind === 'unlock' ? 'Unlock Ƀucks' : 'Confirm transaction',
    )
    setFaceBusy(false)
    if (result.ok) {
      await submitNow(result.pin)
      return
    }
    if (!result.cancelled) {
      setFaceHint(result.message || 'Use your PIN instead.')
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[220] flex justify-center bg-[#07101f]">
      <button
        type="button"
        aria-label="Close PIN pad"
        className="bu-pin-backdrop absolute inset-0 bg-black/55"
        onClick={() => {
          if (!busy && !faceBusy) onClose()
        }}
      />

      <div className="bu-pin-sheet relative z-10 flex h-[100dvh] max-h-[100dvh] w-full max-w-md flex-col overflow-hidden overscroll-none shadow-[0_0_0_1px_rgba(255,255,255,0.06)] supports-[height:100svh]:h-[100svh] supports-[height:100svh]:max-h-[100svh]">
        {/* Top stage — keep compact so the keypad can own the lower half */}
        <div
          className={`relative flex min-h-0 flex-col overflow-hidden text-white ${
            isUnlock ? 'flex-[0.88]' : 'flex-[0.92]'
          }`}
          style={{
            background: `linear-gradient(165deg, ${greeting.panelFrom} 0%, #0b1733 52%, #07101f 100%)`,
          }}
        >
          {/* Season art plate */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={greeting.art}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.38]"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(7,16,31,0.35) 0%, rgba(7,16,31,0.55) 42%, rgba(7,16,31,0.88) 100%)',
            }}
          />
          <SeasonAtmosphere variant="app" className="pointer-events-none absolute inset-0" />

          {/* Soft season ornaments */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/season/snowflake-cut.png"
            alt=""
            className="pointer-events-none absolute -right-4 top-10 h-24 w-24 rotate-12 opacity-40"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/season/tree-cut.png"
            alt=""
            className="pointer-events-none absolute -left-3 bottom-16 h-28 w-28 -rotate-6 opacity-35"
          />

          <div className="relative z-[1] flex min-h-0 flex-1 flex-col px-4 pb-2 pt-[max(0.55rem,env(safe-area-inset-top))] sm:px-5">
            <div className="flex shrink-0 items-center justify-between gap-2">
              {showFace ? (
                <button
                  type="button"
                  disabled={locked}
                  onClick={() => void unlockWithFace()}
                  className="bu-press rounded-full bg-white/10 p-2 text-white disabled:opacity-50"
                  aria-label={availability?.label || 'Face unlock'}
                >
                  <ScanFace className="h-5 w-5" />
                </button>
              ) : (
                <span className="h-9 w-9 shrink-0" />
              )}

              <p className="text-sm font-semibold tracking-tight text-white">Ƀucks</p>

              <button
                type="button"
                onClick={() => {
                  if (!busy && !faceBusy) onClose()
                }}
                className="rounded-full bg-white/10 p-2 text-white"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-2 shrink-0 text-center text-[10px] font-semibold uppercase tracking-[0.28em] text-white/55">
              {heading}
            </p>

            {isUnlock ? (
              <>
                <div
                  className="mx-auto mt-2 w-full max-w-[17.5rem] shrink-0 overflow-hidden rounded-2xl border px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.22)]"
                  style={{
                    borderColor: `color-mix(in oklab, ${greeting.accent} 40%, transparent)`,
                    background: 'rgba(7,16,31,0.55)',
                    backdropFilter: 'blur(10px)',
                  }}
                >
                  <p
                    className="text-[9px] font-semibold uppercase tracking-[0.18em]"
                    style={{ color: greeting.accentSoft }}
                  >
                    {greeting.eyebrow}
                  </p>
                  <p className="mt-0.5 text-[13px] font-semibold leading-snug text-white">{greeting.headline}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-white/70">{greeting.greeting}</p>
                  <p
                    className="mt-1 text-[11px] font-medium leading-snug transition-opacity duration-300"
                    style={{ color: greeting.accentSoft, opacity: sloganFade ? 1 : 0 }}
                  >
                    {slogan}
                  </p>
                </div>

                <div className="mt-auto flex justify-center pb-1 pt-2">
                  <div
                    className="w-full max-w-[19rem] rounded-2xl border px-3 py-2.5 shadow-[0_14px_36px_rgba(7,16,31,0.35)]"
                    style={{
                      borderColor: 'rgba(201,200,234,0.35)',
                      background:
                        'linear-gradient(165deg, rgba(244,247,255,0.96), rgba(224,223,245,0.92))',
                    }}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2f7bff]/20 text-[#0b1733]">
                        <TipIcon name={tip.icon} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#2f7bff]">
                          Security tip
                        </p>
                        <p className="mt-1 text-[12px] font-medium leading-snug text-[#0b1733]">{tip.text}</p>
                        {subtitle ? (
                          <p className="mt-1 text-[11px] leading-snug text-[#0b1733]/55">{subtitle}</p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-2 flex min-h-0 flex-1 flex-col">
                <div
                  className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-[24px] border px-3.5 py-3 shadow-[0_18px_48px_rgba(7,16,31,0.32)] sm:px-4 sm:py-3.5"
                  style={{
                    borderColor: 'rgba(244,247,255,0.55)',
                    background:
                      'linear-gradient(180deg, rgba(255,255,255,0.97) 0%, rgba(232,231,247,0.95) 100%)',
                  }}
                >
                  <p className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#2f7bff]">
                    Review receiver
                  </p>

                  <div
                    className="relative shrink-0 overflow-hidden rounded-[20px] p-3 text-white shadow-[0_16px_32px_rgba(7,16,31,0.28)]"
                    style={
                      details?.giftBrandId
                        ? (() => {
                            const theme = giftCardTheme(details.giftBrandId)
                            return {
                              background: `radial-gradient(120% 80% at 100% 0%, ${theme.glow} 0%, transparent 55%), linear-gradient(165deg, ${theme.ticketA} 0%, ${theme.ticketC} 100%)`,
                              boxShadow: `inset 0 0 0 1px ${theme.accent}38`,
                            }
                          })()
                        : { background: '#07101f' }
                    }
                  >
                    <div className="relative flex items-start gap-2.5">
                      {details?.giftBrandLogo ? (
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={details.giftBrandLogo} alt="" className="h-full w-full object-contain" />
                        </span>
                      ) : details?.networkId ? (
                        <NetworkLogo networkId={details.networkId} className="h-10 w-10" />
                      ) : details?.bankCode || details?.bankName ? (
                        <BankLogo
                          bankCode={details.bankCode}
                          bankName={details.bankName}
                          className="h-10 w-10"
                        />
                      ) : (
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#2f7bff] text-base font-semibold text-white">
                          {(details?.recipient || 'B').trim().charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate text-[1.05rem] font-semibold leading-tight tracking-tight"
                          style={
                            details?.giftBrandId
                              ? { color: giftCardTheme(details.giftBrandId).accent }
                              : undefined
                          }
                        >
                          {prettyPersonName(details?.recipient || subtitle || 'Receiver')}
                        </p>
                        {details?.handle ? (
                          <p className="mt-0.5 truncate text-[12px] text-white/70">
                            @{details.handle.replace(/^@/, '')}
                          </p>
                        ) : details?.destination && details?.giftBrandId ? (
                          <p className="mt-0.5 truncate text-[12px] text-white/70">{details.destination}</p>
                        ) : null}
                      </div>
                    </div>

                    {!details?.giftBrandId ? (
                      <div className="relative mt-2.5 grid grid-cols-2 gap-2">
                        <div className="rounded-2xl bg-white/10 px-2.5 py-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#22e0ff]/80">
                            {details?.networkId
                              ? 'Network'
                              : details?.bankName || details?.destination
                                ? 'Bank'
                                : 'Via'}
                          </p>
                          <p className="mt-1 truncate text-[12px] font-semibold leading-snug text-white">
                            {details?.bankName || details?.destination || 'Ƀucks'}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-white/10 px-2.5 py-2">
                          <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#22e0ff]/80">
                            {details?.networkId ? 'Number' : 'Account'}
                          </p>
                          <p className="mt-1 font-mono text-[13px] font-semibold tracking-wide text-white">
                            {formatAccountReview(details?.accountNumber) || details?.handle || 'Wallet'}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <div className="min-h-0 shrink space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0b1733]/40">
                      Amount
                    </p>
                    {details?.amount ? (
                      <p className="text-[clamp(1.45rem,4.8dvh,2rem)] font-bold leading-none tracking-tight text-[#07101f]">
                        {details.amount}
                      </p>
                    ) : null}
                    {details?.amountHint ? (
                      <p className="text-[12px] font-medium leading-snug text-[#0b1733]/60">
                        {details.amountHint}
                      </p>
                    ) : null}
                  </div>

                  <p className="mt-auto shrink-0 text-[11px] font-medium leading-normal text-[#0b1733]/45">
                    Enter PIN below to confirm.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom keypad — pinned to the phone bottom, scales with screen height */}
        <div
          className="relative flex min-h-0 flex-[1.18] flex-col rounded-t-[28px] px-4 pt-2 text-[#0b1733] shadow-[0_-12px_40px_rgba(7,16,31,0.35)] sm:rounded-t-[32px] sm:px-5"
          style={{
            background:
              'linear-gradient(180deg, #f4f7ff 0%, #e8e7f7 48%, #f4f7ff 100%)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.85), 0 -12px 40px rgba(7,16,31,0.35)',
            paddingBottom: 'max(0.4rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Fills the gap above the keyboard; keypad block below stays put */}
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[clamp(0.55rem,2dvh,1rem)] px-1">
            <div
              className={`flex w-full max-w-[22rem] justify-between px-[clamp(0.75rem,4vw,1.75rem)] ${shake ? 'bu-pin-shake' : ''}`}
            >
              {Array.from({ length: 6 }).map((_, index) => {
                const filled = index < pin.length
                const active = index === pin.length && pin.length < 6
                return (
                  <span
                    key={index}
                    className={`aspect-square h-[clamp(1.15rem,4.6dvh,1.65rem)] w-[clamp(1.15rem,4.6dvh,1.65rem)] rounded-full border-[3px] transition-all duration-150 ${
                      filled
                        ? 'scale-110 border-[#2f7bff] bg-[#2f7bff]'
                        : active
                          ? 'border-[#2f7bff] bg-transparent'
                          : 'border-[#0b1733]/22 bg-transparent'
                    }`}
                  />
                )
              })}
            </div>

            {forgotHref ? (
              <a
                href={forgotHref}
                className="text-[clamp(1.05rem,2.8dvh,1.2rem)] font-semibold tracking-tight text-[#2f7bff] underline-offset-2 hover:underline"
              >
                Forgot PIN?
              </a>
            ) : null}

            {error ? <p className="text-center text-sm text-[#ef4444]">{error}</p> : null}
            {faceHint ? <p className="text-center text-sm text-[#8b5cf6]">{faceHint}</p> : null}

            {showFace ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => void unlockWithFace()}
                className="bu-press flex w-full max-w-sm items-center justify-center gap-2 rounded-2xl border border-[#0b1733]/12 bg-white/70 py-2.5 text-sm font-semibold text-[#0b1733] disabled:opacity-50"
              >
                <ScanFace className="h-4 w-4 text-[#2f7bff]" />
                {faceBusy ? 'Checking…' : `Use ${availability?.label || 'Face unlock'}`}
              </button>
            ) : null}
          </div>

          <div className="mt-0 flex w-full shrink-0 flex-col">
            <div className="mx-auto grid w-full max-w-sm grid-cols-3 gap-x-2 gap-y-1 sm:gap-x-3">
              {keys.map((key, index) => {
                if (key === '') return <div key={`spacer-${index}`} />
                const isPressed = pressedKey === key
                const isDel = key === 'del'
                return (
                  <button
                    key={`${key}-${index}`}
                    type="button"
                    disabled={locked}
                    onClick={() => press(key)}
                    className={`bu-press flex h-[clamp(2.45rem,7.2dvh,3.15rem)] items-center justify-center rounded-full text-[clamp(1.15rem,4.4dvh,1.35rem)] font-semibold transition disabled:opacity-50 ${
                      isDel
                        ? 'text-[#2f7bff]'
                        : isPressed
                          ? 'bg-[#2f7bff]/18 text-[#0b1733]'
                          : 'bg-transparent text-[#0b1733] hover:bg-[#2f7bff]/10'
                    }`}
                  >
                    {isDel ? <Delete className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.25} /> : key}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              disabled={locked || !canConfirm}
              onClick={() => void submitNow(pin)}
              className="bu-press mt-2 w-full rounded-2xl bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] py-[clamp(0.7rem,1.8dvh,0.95rem)] text-sm font-semibold text-white shadow-[0_10px_24px_rgba(47,123,255,0.28)] transition disabled:opacity-40"
            >
              {locked ? 'Checking…' : tipKind === 'unlock' ? 'Unlock' : 'Confirm PIN'}
            </button>

            <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[10px] text-[#0b1733]/45">
              <CircleHelp className="h-3.5 w-3.5" />
              Your Ƀucks wallet is secured — stay alert.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
