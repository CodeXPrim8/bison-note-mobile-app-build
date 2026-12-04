'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Delete, Eye, Lock, ScanFace, ScanSearch, ShieldCheck, UserRoundCheck, X } from 'lucide-react'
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
  networkId?: string
  giftBrandId?: GiftCardBrandId
  giftBrandLogo?: string
}

function prettyPersonName(raw: string) {
  const value = raw.trim()
  if (!value) return value
  const letters = value.replace(/[^A-Za-z]/g, '')
  if (letters && (letters === letters.toUpperCase() || letters === letters.toLowerCase())) {
    return value.toLowerCase().replace(/\b([a-z])/g, (char) => char.toUpperCase())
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
  title?: string
  subtitle?: string
  details?: PinTransactionDetails | null
  tipKind?: PinTipKind
  busy?: boolean
  error?: string | null
  onClose: () => void
  onSubmit: (pin: string) => void | Promise<void>
  biometric?: boolean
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
  const [mounted, setMounted] = useState(false)
  const submittingRef = useRef(false)

  const tip = useMemo(() => pickPinSecurityTip(tipKind, tipSalt || 1), [tipKind, tipSalt])
  const heading = title || (tipKind === 'unlock' ? 'Unlock Ƀucks' : 'Confirm with PIN')
  const isUnlock = tipKind === 'unlock'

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
    const result = await loadBiometricCredentials(isUnlock ? 'Unlock Ƀucks' : 'Confirm transaction')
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
    <div className="fixed inset-0 z-[220] flex items-end justify-center touch-manipulation sm:items-center">
      <button
        type="button"
        aria-label="Close PIN pad"
        className="bu-pin-backdrop absolute inset-0 bg-[#07101f]/70"
        onClick={() => {
          if (!busy && !faceBusy) onClose()
        }}
      />

      <div className="bu-pin-sheet relative z-10 w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] bg-[#eef1fb] px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-16px_40px_rgba(7,16,31,0.28)] sm:mb-8 sm:max-h-[90dvh] sm:rounded-[28px]">
        <div className="mb-3 flex items-center justify-between">
          {showFace ? (
            <button
              type="button"
              disabled={locked}
              onClick={() => void unlockWithFace()}
              className="bu-press rounded-full bg-white p-2 text-[#2f7bff] shadow-sm disabled:opacity-50"
              aria-label={availability?.label || 'Face unlock'}
            >
              <ScanFace className="h-5 w-5" />
            </button>
          ) : (
            <span className="h-9 w-9" />
          )}
          <p className="text-[13px] font-semibold text-[#07101f]">Ƀucks</p>
          <button
            type="button"
            onClick={() => {
              if (!busy && !faceBusy) onClose()
            }}
            className="rounded-full bg-white p-2 text-[#07101f] shadow-sm"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isUnlock ? (
          <div className="rounded-[22px] bg-white px-4 py-3 text-center shadow-[0_8px_24px_rgba(7,16,31,0.08)]">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#2f7bff]">{heading}</p>
            <div className="mt-2 flex items-start justify-center gap-2 text-left">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#2f7bff]/12 text-[#0b1733]">
                <TipIcon name={tip.icon} />
              </span>
              <p className="text-[13px] leading-snug text-[#0b1733]/75">{subtitle || tip.text}</p>
            </div>
          </div>
        ) : (
          <div className="rounded-[22px] bg-white px-3 py-3 shadow-[0_8px_24px_rgba(7,16,31,0.08)]">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#2f7bff]">Review receiver</p>
            <div
              className="relative mt-2 overflow-hidden rounded-[16px] p-2.5 text-white"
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
              <div className="flex items-center gap-2.5">
                {details?.giftBrandLogo ? (
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/95 p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={details.giftBrandLogo} alt="" className="h-full w-full object-contain" />
                  </span>
                ) : details?.networkId ? (
                  <NetworkLogo networkId={details.networkId} className="h-9 w-9" />
                ) : details?.bankCode || details?.bankName ? (
                  <BankLogo bankCode={details.bankCode} bankName={details.bankName} className="h-9 w-9" />
                ) : (
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2f7bff] text-sm font-semibold text-white">
                    {(details?.recipient || 'B').trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-tight text-white">
                    {prettyPersonName(details?.recipient || subtitle || 'Receiver')}
                  </p>
                  {details?.handle ? (
                    <p className="mt-0.5 truncate text-[12px] text-white/70">@{details.handle.replace(/^@/, '')}</p>
                  ) : details?.destination && details?.giftBrandId ? (
                    <p className="mt-0.5 truncate text-[12px] text-white/70">{details.destination}</p>
                  ) : null}
                </div>
              </div>
              {!details?.giftBrandId ? (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <div className="rounded-xl bg-white/10 px-2 py-1.5">
                    <p className="text-[8px] font-semibold uppercase tracking-[0.14em] text-[#22e0ff]/80">
                      {details?.networkId ? 'Network' : details?.bankName || details?.destination ? 'Bank' : 'Via'}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] font-semibold text-white">
                      {details?.bankName || details?.destination || 'Ƀucks'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 px-2 py-1.5">
                    <p className="text-[8px] font-semibold uppercase tracking-[0.14em] text-[#22e0ff]/80">
                      {details?.networkId ? 'Number' : 'Account'}
                    </p>
                    <p className="mt-0.5 font-mono text-[13px] font-semibold tracking-wide text-white">
                      {formatAccountReview(details?.accountNumber) || details?.handle || 'Wallet'}
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
            <div className="mt-2.5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-[#0b1733]/40">Amount</p>
              {details?.amount ? (
                <p className="mt-0.5 text-[1.5rem] font-bold leading-none tracking-tight text-[#07101f]">{details.amount}</p>
              ) : null}
              {details?.amountHint ? (
                <p className="mt-1 text-[12px] font-medium text-[#0b1733]/60">{details.amountHint}</p>
              ) : null}
            </div>
          </div>
        )}

        <div className="mt-4">
          <p className="text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-[#0b1733]/45">Enter PIN</p>
          <div className={`mt-3 flex justify-center gap-3 ${shake ? 'bu-pin-shake' : ''}`}>
            {Array.from({ length: 6 }).map((_, index) => {
              const filled = index < pin.length
              const active = index === pin.length && pin.length < 6
              return (
                <span
                  key={index}
                  className={`h-3.5 w-3.5 rounded-full border-2 transition ${
                    filled
                      ? 'border-[#2f7bff] bg-[#2f7bff]'
                      : active
                        ? 'border-[#2f7bff] bg-transparent'
                        : 'border-[#0b1733]/18 bg-transparent'
                  }`}
                />
              )
            })}
          </div>

          {error ? <p className="mt-2 text-center text-sm text-[#ef4444]">{error}</p> : null}
          {faceHint ? <p className="mt-2 text-center text-sm text-[#8b5cf6]">{faceHint}</p> : null}

          <div className="mx-auto mt-4 grid max-w-[20rem] grid-cols-3 gap-2.5">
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
                  className={`bu-press flex h-14 items-center justify-center rounded-2xl text-[22px] font-semibold text-[#07101f] shadow-[0_6px_16px_rgba(11,23,51,0.08)] transition disabled:opacity-50 ${
                    isDel ? 'bg-white text-[#2f7bff]' : isPressed ? 'bg-[#dce7ff]' : 'bg-white'
                  }`}
                >
                  {isDel ? <Delete className="h-5 w-5" strokeWidth={2.25} /> : key}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            disabled={locked || !canConfirm}
            onClick={() => void submitNow(pin)}
            className="bu-press mt-4 w-full rounded-full py-3.5 text-[16px] font-semibold text-white transition disabled:bg-[#9aa3b8] disabled:opacity-100 enabled:bg-gradient-to-r enabled:from-[#2f7bff] enabled:to-[#8b5cf6]"
          >
            {locked ? 'Checking…' : 'Enter'}
          </button>

          {forgotHref ? (
            <a href={forgotHref} className="mt-3 block text-center text-sm font-semibold text-[#2f7bff]">
              Forgot PIN?
            </a>
          ) : (
            <div className="h-2" />
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
