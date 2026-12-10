'use client'

import { useRef, useState } from 'react'
import { ArrowLeft, Check, Delete } from 'lucide-react'
import { GiftCardInvoiceCard, giftCardShareText, type GiftCardInvoiceData } from '@/components/gift-card-invoice'
import { useAccount } from '@/components/account-store'
import { formatBu } from '@/lib/bu-rate'
import {
  GIFT_CARD_BRANDS,
  giftCardTheme,
  type GiftCardBrand,
  type GiftCardPlan,
} from '@/lib/vtu/gift-cards'

type Step = 'brands' | 'plans' | 'pin' | 'done'

const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const

export default function BuyGiftCards({ onBack }: { onBack?: () => void }) {
  const { buBalance } = useAccount()
  const [step, setStep] = useState<Step>('brands')
  const [brand, setBrand] = useState<GiftCardBrand>(GIFT_CARD_BRANDS[0])
  const [plan, setPlan] = useState<GiftCardPlan>(GIFT_CARD_BRANDS[0].plans[2] || GIFT_CARD_BRANDS[0].plans[0])
  const [message, setMessage] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)
  const [receipt, setReceipt] = useState<GiftCardInvoiceData | null>(null)
  const [shareHint, setShareHint] = useState<string | null>(null)
  const submittingRef = useRef(false)

  const save = Math.max(0, plan.market - plan.bucks)
  const theme = giftCardTheme(brand.id)

  function openBrand(next: GiftCardBrand) {
    setBrand(next)
    setPlan(next.plans[2] || next.plans[1] || next.plans[0])
    setMessage(null)
    setStep('plans')
  }

  function openPin() {
    setPin('')
    setPinError(null)
    submittingRef.current = false
    setStep('pin')
  }

  async function pay(nextPin: string) {
    if (submittingRef.current || pinBusy) return
    submittingRef.current = true
    setPinBusy(true)
    setPinError(null)
    try {
      const res = await fetch('/api/vtu/gift-cards/purchase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_id: brand.id,
          plan_id: plan.id,
          pin: nextPin,
        }),
      })
      const json = await res.json()
      if (!json.status) {
        setPinError(json.message ?? 'Payment failed')
        setPin('')
        return
      }
      setReceipt({
        number: String(json.data.invoice_number),
        issuedAt: String(json.data.issued_at),
        brandId: brand.id,
        brandName: String(json.data.brand_name),
        brandLogo: String(json.data.brand_logo),
        planName: String(json.data.plan_name),
        planDetail: String(json.data.plan_detail),
        amountBu: Number(json.data.bu),
        redeemCode: String(json.data.redeem_code),
        demo: Boolean(json.data.demo),
      })
      setStep('done')
      setPin('')
      if (json.data.message) setMessage(String(json.data.message))
    } catch {
      setPinError('Payment failed. Try again.')
      setPin('')
    } finally {
      submittingRef.current = false
      setPinBusy(false)
    }
  }

  function pressKey(key: (typeof PIN_KEYS)[number]) {
    if (pinBusy || key === '') return
    setPinError(null)
    if (key === 'del') {
      setPin((value) => value.slice(0, -1))
      return
    }
    setPin((value) => (value.length >= 6 ? value : `${value}${key}`))
  }

  async function copyCode() {
    if (!receipt) return
    try {
      await navigator.clipboard.writeText(receipt.redeemCode)
      setShareHint('Code copied')
      window.setTimeout(() => setShareHint(null), 1400)
    } catch {
      setShareHint('Could not copy')
    }
  }

  async function shareReceipt() {
    if (!receipt) return
    const text = giftCardShareText(receipt)
    try {
      if (navigator.share) {
        await navigator.share({ title: `Ƀucks · ${receipt.brandName} invoice`, text })
        return
      }
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(text)
      setShareHint('Copied for sharing')
      window.setTimeout(() => setShareHint(null), 1400)
    } catch {
      setShareHint('Share unavailable')
    }
  }

  const headerTitle =
    step === 'plans'
      ? `${brand.name} plans`
      : step === 'pin'
        ? 'Confirm with PIN'
        : step === 'done'
          ? 'Invoice'
          : 'Buy plan'

  const isPin = step === 'pin'

  return (
    <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
      <Header title="More" onBack={onBack} />
      <div className="bu-glass-soft rounded-3xl p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Coming soon</p>
        <p className="mt-2 text-sm leading-relaxed text-neutral-600">More services will open here soon.</p>
      </div>
    </div>
  )

  return (
    <div
      className={`bu-user-shell mx-auto flex max-w-lg flex-col px-4 ${
        isPin
          ? 'h-[100dvh] max-h-[100dvh] overflow-hidden pb-[calc(4.75rem+env(safe-area-inset-bottom))] pt-3'
          : 'min-h-full pb-28 pt-4'
      }`}
    >
      <Header
        compact={isPin}
        title={headerTitle}
        onBack={
          step === 'plans'
            ? () => setStep('brands')
            : step === 'pin'
              ? () => {
                  setStep('plans')
                  setPin('')
                  setPinError(null)
                }
              : step === 'done'
                ? () => {
                    setStep('brands')
                    setReceipt(null)
                    setMessage(null)
                  }
                : onBack
        }
      />

      {step !== 'done' && !isPin ? (
        <div className="relative mb-5 shrink-0 overflow-hidden rounded-[24px] bg-gradient-to-br from-[#0b1733] via-[#142a56] to-[#2f7bff] px-5 py-5 text-white shadow-[0_18px_40px_rgba(11,23,51,0.28)]">
          <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#e50914]/20 blur-2xl" />
          <div className="relative">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">Wallet</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatBu(buBalance)} ɃU</p>
            <p className="mt-1 text-xs text-white/65">1 ɃU = ₦1 · pay with Ƀucks</p>
          </div>
        </div>
      ) : null}

      {message && step !== 'done' ? (
        <p className="mb-3 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">{message}</p>
      ) : null}

      {step === 'brands' ? (
        <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
            Popular in Nigeria
          </p>
          <div className="mt-3 space-y-2.5">
            {GIFT_CARD_BRANDS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openBrand(item)}
                className="bu-press flex w-full items-center gap-3 rounded-[20px] border border-black/8 bg-white/90 px-3.5 py-3 text-left"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-black/6 bg-white p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.logo} alt="" className="h-full w-full object-contain" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold text-[#07101f]">{item.name}</span>
                  <span className="mt-0.5 block text-[12px] text-neutral-500">{item.blurb}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {step === 'plans' ? (
        <div className="space-y-4">
          <div className="bu-glass-soft flex items-center gap-3 rounded-[24px] px-4 py-3.5">
            <span className="inline-flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl border border-black/6 bg-white p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={brand.logo} alt="" className="h-full w-full object-contain" />
            </span>
            <div>
              <p className="text-base font-bold text-[#07101f]">{brand.name}</p>
              <p className="text-[12px] text-neutral-500">Pick a plan · prices in ɃU</p>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
              Choose a plan
            </p>
            {brand.plans.map((item) => {
              const active = plan.id === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPlan(item)}
                  className={`bu-press flex w-full items-start justify-between gap-3 rounded-[20px] border px-3.5 py-3.5 text-left transition ${
                    active
                      ? 'border-[#2f7bff] bg-[#2f7bff]/10 shadow-[0_10px_24px_rgba(47,123,255,0.14)]'
                      : 'border-black/8 bg-white/90'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-[15px] font-bold text-[#07101f]">{item.name}</span>
                      {active ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2f7bff] text-white">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-[12px] text-neutral-500">{item.detail}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[15px] font-bold text-[#0b1733]">
                      {item.bucks.toLocaleString('en-NG')} ɃU
                    </span>
                    <span className="mt-0.5 block text-[11px] text-neutral-400 line-through">
                      ₦{item.market.toLocaleString('en-NG')}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="bu-glass-soft rounded-[22px] px-4 py-3.5 text-sm">
            <div className="flex justify-between gap-3 py-1">
              <span className="text-neutral-500">Plan</span>
              <strong>{plan.name}</strong>
            </div>
            <div className="flex justify-between gap-3 py-1">
              <span className="text-neutral-500">Usual price</span>
              <span>₦{plan.market.toLocaleString('en-NG')}</span>
            </div>
            <div className="flex justify-between gap-3 py-1">
              <span className="text-neutral-500">You pay on Bucks</span>
              <strong>{plan.bucks.toLocaleString('en-NG')} ɃU</strong>
            </div>
            <div className="flex justify-between gap-3 py-1">
              <span className="text-neutral-500">You save</span>
              <span className="rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[12px] font-bold text-emerald-700">
                ₦{save.toLocaleString('en-NG')}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setStep('brands')}
              className="bu-press rounded-full bg-black/5 px-4 py-3.5 text-sm font-semibold text-[#0b1733]/80"
            >
              Back
            </button>
            <button
              type="button"
              onClick={openPin}
              className="bu-press flex-1 rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white"
            >
              Pay {plan.bucks.toLocaleString('en-NG')} ɃU
            </button>
          </div>
        </div>
      ) : null}

      {step === 'pin' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Nudge wallet + review down a little; scales with screen height */}
          <div
            className="flex shrink-0 flex-col"
            style={{
              marginTop: 'clamp(0.35rem, 2.2dvh, 1.1rem)',
              gap: 'clamp(0.55rem, 1.6dvh, 0.9rem)',
            }}
          >
            <div
              className="relative overflow-hidden rounded-[22px] bg-gradient-to-br from-[#0b1733] via-[#142a56] to-[#2f7bff] text-white shadow-[0_14px_32px_rgba(11,23,51,0.26)]"
              style={{
                padding: 'clamp(0.7rem, 1.8dvh, 1rem) clamp(0.9rem, 3.5vw, 1.15rem)',
              }}
            >
              <div className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-[#e50914]/20 blur-2xl" />
              <div className="relative">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">Wallet</p>
                <p
                  className="font-bold tracking-tight"
                  style={{ fontSize: 'clamp(1.35rem, 3.6dvh, 1.75rem)', marginTop: '0.2rem' }}
                >
                  {formatBu(buBalance)} ɃU
                </p>
                <p className="mt-0.5 text-[11px] text-white/65 sm:text-xs">1 ɃU = ₦1 · pay with Ƀucks</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-[20px] border border-black/8 bg-white shadow-[0_10px_28px_rgba(11,23,51,0.08)]">
              <div
                className="relative overflow-hidden text-white"
                style={{
                  padding: 'clamp(0.65rem, 1.6dvh, 0.95rem) 1rem',
                  background:
                    brand.id === 'netflix'
                      ? `linear-gradient(115deg, rgba(229,9,20,0.18) 0%, transparent 42%), linear-gradient(180deg, #141414 0%, #050505 100%)`
                      : brand.id === 'spotify'
                        ? `linear-gradient(115deg, rgba(29,185,84,0.2) 0%, transparent 45%), linear-gradient(180deg, #121212 0%, #050505 100%)`
                        : `linear-gradient(115deg, rgba(255,255,255,0.08) 0%, transparent 40%), linear-gradient(180deg, #1c1c1e 0%, #0a0a0a 100%)`,
                  boxShadow:
                    brand.id === 'netflix'
                      ? 'inset 0 0 0 1px rgba(229,9,20,0.22)'
                      : brand.id === 'spotify'
                        ? 'inset 0 0 0 1px rgba(29,185,84,0.2)'
                        : undefined,
                }}
              >
                <div
                  className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full blur-[2px]"
                  style={{
                    background: `radial-gradient(circle, ${theme.glow} 0%, transparent 70%)`,
                  }}
                />
                <div
                  className="pointer-events-none absolute -bottom-24 -left-10 h-52 w-52 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${theme.glow2} 0%, transparent 68%)`,
                  }}
                />
                <div className="relative z-[1]">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">Review</p>
                  <p
                    className="font-extrabold tracking-tight"
                    style={{ fontSize: 'clamp(1rem, 2.6dvh, 1.15rem)', marginTop: '0.2rem' }}
                  >
                    <span style={{ color: theme.accent, textShadow: `0 0 18px ${theme.glow}` }}>
                      {brand.name}
                    </span>
                    <span className="text-white"> · {plan.name}</span>
                  </p>
                  <p className="mt-0.5 text-[12px] text-white/75">{plan.detail}</p>
                </div>
              </div>
              <div
                className="flex items-center justify-between gap-3 px-4"
                style={{ paddingTop: 'clamp(0.55rem, 1.4dvh, 0.75rem)', paddingBottom: 'clamp(0.55rem, 1.4dvh, 0.75rem)' }}
              >
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-500">Pay</span>
                <strong
                  className="font-extrabold text-[#07101f]"
                  style={{ fontSize: 'clamp(1rem, 2.6dvh, 1.15rem)' }}
                >
                  {plan.bucks.toLocaleString('en-NG')} ɃU
                </strong>
              </div>
            </div>
          </div>

          <div
            className="mt-auto flex min-h-0 flex-col"
            style={{ paddingTop: 'clamp(0.55rem, 2dvh, 1rem)' }}
          >
            <p className="text-center text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
              Enter PIN
            </p>
            <div
              className="flex w-full max-w-[22rem] justify-between self-center px-[clamp(0.5rem,3vw,1.5rem)]"
              style={{
                marginTop: 'clamp(0.55rem, 1.4dvh, 0.8rem)',
                marginBottom: 'clamp(0.45rem, 1.2dvh, 0.7rem)',
              }}
            >
              {Array.from({ length: 6 }).map((_, index) => {
                const filled = index < pin.length
                const active = index === pin.length && pin.length < 6
                return (
                  <span
                    key={index}
                    className={`aspect-square h-[clamp(1.05rem,3.8dvh,1.45rem)] w-[clamp(1.05rem,3.8dvh,1.45rem)] rounded-full border-[2.5px] transition-all duration-150 ${
                      filled
                        ? 'scale-110 border-[#2f7bff] bg-[#2f7bff] shadow-[0_0_0_3px_rgba(47,123,255,0.16)]'
                        : active
                          ? 'border-[#2f7bff] bg-transparent shadow-[0_0_0_3px_rgba(47,123,255,0.12)]'
                          : 'border-[#0b1733]/20 bg-transparent'
                    }`}
                  />
                )
              })}
            </div>

            {pinError ? (
              <p className="mb-1.5 text-center text-sm font-medium text-red-500">{pinError}</p>
            ) : null}
            {pinBusy ? (
              <p className="mb-1.5 text-center text-sm font-medium text-[#1f5fd6]">Confirming…</p>
            ) : null}

            <div className="grid grid-cols-3 gap-[clamp(0.35rem,1.2dvh,0.5rem)]">
              {PIN_KEYS.map((key, index) => {
                if (key === '') return <div key={`spacer-${index}`} />
                const isDel = key === 'del'
                return (
                  <button
                    key={`${key}-${index}`}
                    type="button"
                    disabled={pinBusy}
                    onClick={() => pressKey(key)}
                    className="bu-press rounded-[12px] border border-black/8 bg-white text-[clamp(1rem,2.8dvh,1.1rem)] font-bold text-[#07101f] disabled:opacity-50"
                    style={{ paddingBlock: 'clamp(0.5rem, 1.7dvh, 0.85rem)' }}
                  >
                    {isDel ? <Delete className="mx-auto h-5 w-5 text-[#0b1733]/70" strokeWidth={2.25} /> : key}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              disabled={pinBusy || pin.length < 4}
              onClick={() => void pay(pin)}
              className="bu-press w-full rounded-full bg-[#0b1733] text-sm font-bold text-white disabled:opacity-40"
              style={{
                marginTop: 'clamp(0.4rem, 1.2dvh, 0.65rem)',
                paddingBlock: 'clamp(0.65rem, 1.6dvh, 0.85rem)',
              }}
            >
              {pinBusy ? 'Confirming…' : 'Enter'}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'done' && receipt ? (
        <div className="space-y-3">
          {message ? (
            <p className="rounded-2xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">{message}</p>
          ) : null}
          <GiftCardInvoiceCard invoice={receipt} />
          {shareHint ? (
            <p className="text-center text-[12px] font-semibold text-[#1f5fd6]">{shareHint}</p>
          ) : null}
          <div className="grid grid-cols-2 gap-2 px-1">
            <button
              type="button"
              onClick={() => void copyCode()}
              className="bu-press rounded-full border border-black/8 bg-white py-3.5 text-sm font-bold text-[#07101f]"
            >
              Copy code
            </button>
            <button
              type="button"
              onClick={() => void shareReceipt()}
              className="bu-press rounded-full bg-[#2f7bff] py-3.5 text-sm font-bold text-white"
            >
              Share
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('brands')
              setReceipt(null)
              setMessage(null)
            }}
            className="bu-press w-full rounded-full bg-black/5 py-3 text-sm font-semibold text-[#0b1733]/80"
          >
            Buy another
          </button>
        </div>
      ) : null}
    </div>
  )
}

function Header({
  title,
  onBack,
  compact = false,
}: {
  title: string
  onBack?: () => void
  compact?: boolean
}) {
  return (
    <div
      className={`flex shrink-0 items-center justify-between gap-3 ${compact ? '' : 'mb-4'}`}
      style={compact ? { marginBottom: 'clamp(0.15rem, 0.8dvh, 0.45rem)' } : undefined}
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Subscriptions</p>
        <h1
          className={`font-bold tracking-tight text-[#07101f] ${compact ? 'text-[clamp(1.2rem,3.2dvh,1.4rem)]' : 'text-2xl'}`}
        >
          {title}
        </h1>
      </div>
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="bu-press inline-flex items-center gap-1 rounded-full bg-black/5 px-3 py-2 text-sm font-semibold text-[#0b1733]/80"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
          {compact ? null : <span>Back</span>}
        </button>
      ) : null}
    </div>
  )
}
