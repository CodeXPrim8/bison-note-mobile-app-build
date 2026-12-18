'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, ContactRound, Flame, Smartphone, Wifi } from 'lucide-react'
import { NetworkLogo } from '@/components/network-logo'
import { PinPadModal } from '@/components/pin-pad-modal'
import { useAccount } from '@/components/account-store'
import { formatBu } from '@/lib/bu-rate'
import { displayBuId } from '@/lib/phone'
import type { VtuCatalogItem, VtuProductKind } from '@/lib/vtu/catalog'
import type { VtuNetwork } from '@/lib/vtu/networks'
import { detectNetwork } from '@/lib/vtu/networks'
import { arrangeDataPlans, type ParsedDataPlan } from '@/lib/vtu/plan-display'

type Step = 'phone' | 'products' | 'done'

function formatLocalPhone(raw: string) {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('234') && digits.length === 13) return displayBuId(digits)
  if (digits.length === 11 && digits.startsWith('0')) return digits
  return displayBuId(digits) || digits
}

export default function BuyAirtimeData({
  kind,
  onBack,
}: {
  kind: VtuProductKind
  onBack?: () => void
}) {
  const { buBalance, refreshWallet, applySpendBu } = useAccount()
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [myNumber, setMyNumber] = useState('')
  const [network, setNetwork] = useState<VtuNetwork | null>(null)
  const [products, setProducts] = useState<VtuCatalogItem[]>([])
  const [selected, setSelected] = useState<VtuCatalogItem | null>(null)
  const [customAmount, setCustomAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)
  const [receipt, setReceipt] = useState<{
    label: string
    phone: string
    network: string
    bu: number
    cashbackBu: number
    reference: string
  } | null>(null)
  const [claimCashback, setClaimCashback] = useState(false)

  const title = kind === 'airtime' ? 'Airtime' : 'Data'
  const vtuOpen =
    process.env.NEXT_PUBLIC_VTU_ENABLED === 'true' || process.env.NEXT_PUBLIC_VTU_ENABLED === '1'
  const customNaira = useMemo(() => {
    const n = Number(customAmount.replace(/[^\d]/g, ''))
    return Number.isFinite(n) ? n : 0
  }, [customAmount])
  const validCustomAirtime = kind === 'airtime' && customNaira >= 50 && customNaira <= 50000
  const payNaira = selected?.naira ?? (validCustomAirtime ? customNaira : 0)
  const canPay = Boolean(selected) || validCustomAirtime
  const cashbackPreview = payNaira > 0 ? Math.round(payNaira * 0.02 * 100) / 100 : 0
  const showCashback = claimCashback && cashbackPreview > 0
  const usingMyNumber =
    Boolean(myNumber) && phone.replace(/\D/g, '') === myNumber.replace(/\D/g, '')
  const previewNetwork = useMemo(() => detectNetwork(phone), [phone])
  const dataSections = useMemo(
    () => (kind === 'data' ? arrangeDataPlans(products) : []),
    [kind, products],
  )
  const dataBounds = useMemo(() => {
    if (kind !== 'data' || products.length === 0) return { min: 50, max: 50000 }
    let min = Infinity
    let max = 0
    for (const p of products) {
      if (p.naira > 0 && p.naira < min) min = p.naira
      if (p.naira > max) max = p.naira
    }
    return { min: Number.isFinite(min) ? min : 50, max: max || 50000 }
  }, [kind, products])

  useEffect(() => {
    setStep('phone')
    setPhone('')
    setNetwork(null)
    setProducts([])
    setSelected(null)
    setCustomAmount('')
    setMessage(null)
    setReceipt(null)
    setPinOpen(false)
    setClaimCashback(false)
  }, [kind])

  useEffect(() => {
    let cancelled = false
    async function loadMyNumber() {
      try {
        const cached =
          typeof window !== 'undefined'
            ? window.sessionStorage.getItem('bu_login_phone') || ''
            : ''
        if (cached && !cancelled) setMyNumber(formatLocalPhone(cached))

        const res = await fetch('/api/me?boot=1', { credentials: 'include', cache: 'no-store' })
        const json = await res.json().catch(() => null)
        const profile = json?.data?.profile as { phone_e164?: string; phone?: string } | null
        const fromMe = String(json?.data?.phone || profile?.phone_e164 || profile?.phone || '')
        if (fromMe && !cancelled) {
          const local = formatLocalPhone(fromMe)
          setMyNumber(local)
          try {
            window.sessionStorage.setItem('bu_login_phone', fromMe)
          } catch {
            // ignore
          }
        }
      } catch {
        // keep cache if any
      }
    }
    void loadMyNumber()
    return () => {
      cancelled = true
    }
  }, [])

  async function detect(overridePhone?: string) {
    const target = (overridePhone ?? phone).trim()
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/vtu/detect', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: target, kind }),
      })
      const json = await res.json()
      if (!json.status) {
        setMessage(json.message ?? 'Could not detect network')
        return
      }
      setNetwork(json.data.network as VtuNetwork)
      setProducts((json.data.products ?? []) as VtuCatalogItem[])
      setPhone(String(json.data.phone ?? target))
      setSelected(null)
      setCustomAmount('')
      setStep('products')
    } catch {
      setMessage('Could not detect network. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function useMyNumber() {
    if (!myNumber) {
      setMessage('Your Bucks number is not available yet.')
      return
    }
    setPhone(myNumber)
    setMessage(null)
    void detect(myNumber)
  }

  function openPin() {
    setMessage(null)
    if (kind === 'airtime' && !selected && validCustomAirtime) {
      setPinError(null)
      setPinOpen(true)
      return
    }
    if (!selected) {
      setMessage(kind === 'airtime' ? 'Enter an amount between ₦50 and ₦50,000.' : 'Choose a data plan.')
      return
    }
    setPinError(null)
    setPinOpen(true)
  }

  function pickProduct(item: VtuCatalogItem) {
    setSelected(item)
    setCustomAmount(String(item.naira))
    setMessage(null)
    setPinError(null)
  }

  async function pay(pin: string) {
    setPinBusy(true)
    setPinError(null)
    try {
      const body: Record<string, unknown> = {
        kind,
        phone,
        pin,
        network: network?.id,
        product_id: selected?.id ?? `airtime-${network?.id}-custom`,
        claim_cashback: claimCashback,
      }
      if (!selected && kind === 'airtime') {
        body.custom_naira = customNaira
      }
      const res = await fetch('/api/vtu/purchase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const json = await res.json()
      if (!json.status) {
        setPinError(json.message ?? 'Payment failed')
        return
      }
      setPinOpen(false)
      setReceipt({
        label: String(json.data.label),
        phone: String(json.data.phone),
        network: String(json.data.network).toUpperCase(),
        bu: Number(json.data.bu),
        cashbackBu: Number(json.data.cashback_bu || 0),
        reference: String(json.data.reference),
      })
      setClaimCashback(false)
      setStep('done')
      applySpendBu(Number(json.data.bu), { refresh: true })
      void refreshWallet()
    } catch {
      setPinError('Payment failed. Try again.')
    } finally {
      setPinBusy(false)
    }
  }

  const cashbackToggle = (
    <button
      type="button"
      role="switch"
      aria-checked={claimCashback}
      onClick={() => setClaimCashback((prev) => !prev)}
      className={`bu-press flex w-full items-center justify-between gap-3 rounded-[22px] border px-4 py-3 text-left transition ${
        claimCashback ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-black/8 bg-white/85'
      }`}
    >
      <div>
        <p className="text-sm font-bold text-[#07101f]">Earn 2% cashback on this purchase</p>
        <p className="mt-0.5 text-xs text-neutral-600">
          {claimCashback
            ? cashbackPreview > 0
              ? `You'll get ₦${formatBu(cashbackPreview)} cashback back to your wallet`
              : '2% cashback on — pick an amount'
            : cashbackPreview > 0
              ? `Tap to opt in · get ₦${formatBu(cashbackPreview)} cashback`
              : 'Tap to opt in for 2% cashback'}
        </p>
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
          claimCashback ? 'bg-emerald-500' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
            claimCashback ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </span>
    </button>
  )

  if (!vtuOpen) {
    return (
      <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
        <Header title={title} onBack={onBack} />
        <div className="bu-glass-soft rounded-3xl p-5">
          <p className="text-sm leading-relaxed text-neutral-600">
            {title} top-ups with ɃU will open here once live network delivery is ready.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
      <Header title={title} onBack={onBack} />

      <div className="relative mb-5 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b1733] via-[#142a56] to-[#2f7bff] px-5 py-5 text-white shadow-[0_18px_40px_rgba(11,23,51,0.28)]">
        <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#22e0ff]/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-[#8b5cf6]/25 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">Wallet</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatBu(buBalance)} ɃU</p>
            <p className="mt-1 text-xs text-white/65">1 ɃU = ₦1 · ready to spend</p>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 backdrop-blur">
            {kind === 'airtime' ? <Smartphone className="h-5 w-5" /> : <Wifi className="h-5 w-5" />}
          </span>
        </div>
      </div>

      {message ? (
        <p className="mb-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{message}</p>
      ) : null}

      {step === 'phone' ? (
        <div className="space-y-4">
          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Recipient number
              </p>
              {myNumber ? (
                <button
                  type="button"
                  onClick={useMyNumber}
                  disabled={busy}
                  className={`bu-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                    usingMyNumber
                      ? 'bg-[#2f7bff] text-white'
                      : 'bg-[#2f7bff]/10 text-[#1f5fd6]'
                  }`}
                >
                  <ContactRound className="h-3.5 w-3.5" />
                  My number
                </button>
              ) : null}
            </div>

            <div className="relative">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                placeholder="0803 000 0000"
                className="w-full rounded-2xl border border-black/8 bg-white py-4 pl-4 pr-14 text-lg font-bold tracking-wide text-[#07101f] outline-none ring-[#2f7bff]/30 focus:ring-2"
              />
              {previewNetwork ? (
                <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                  <NetworkLogo networkId={previewNetwork.id} className="h-9 w-9" />
                </span>
              ) : null}
            </div>

            <button
              type="button"
              disabled={busy || phone.trim().length < 10}
              onClick={() => void detect()}
              className="bu-press mt-5 w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white disabled:opacity-45"
            >
              {busy ? 'Detecting…' : 'Continue'}
            </button>
          </div>
        </div>
      ) : null}


      {step === 'products' && network ? (
        <div className="space-y-3.5 pb-28">
          <div className="bu-glass-soft rounded-[24px] px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <NetworkLogo networkId={network.id} className="h-11 w-11 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: network.color }}
                    />
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: network.color }}>
                      {network.name}
                    </p>
                  </div>
                  <p className="mt-0.5 truncate text-base font-bold text-[#07101f]">{phone}</p>
                  {usingMyNumber ? (
                    <p className="text-[11px] font-semibold text-[#1f5fd6]">Your Bucks number</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                className="bu-press shrink-0 rounded-full bg-black/5 px-3 py-1.5 text-xs font-semibold text-[#0b1733]/80"
                onClick={() => {
                  setStep('phone')
                  setSelected(null)
                  setCustomAmount('')
                }}
              >
                Change
              </button>
            </div>
            {myNumber && !usingMyNumber ? (
              <div className="mt-2.5 border-t border-black/5 pt-2.5">
                <button
                  type="button"
                  onClick={useMyNumber}
                  disabled={busy}
                  className="bu-press inline-flex items-center gap-1.5 rounded-full bg-[#2f7bff]/10 px-3 py-1.5 text-xs font-bold text-[#1f5fd6]"
                >
                  <ContactRound className="h-3.5 w-3.5" />
                  Switch to my number
                </button>
              </div>
            ) : null}
          </div>

          {kind === 'airtime' ? (
            <div className="bu-glass-soft rounded-[26px] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                  Amount
                </p>
                <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#0b1733]/75">
                  Min ₦50 – Max ₦50,000
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-2xl border border-neutral-200/90 bg-white px-3.5 focus-within:border-[#2f7bff] focus-within:ring-2 focus-within:ring-[#2f7bff]/15">
                <span className="text-xl font-bold text-neutral-400">₦</span>
                <input
                  type="text"
                  value={customAmount ? Number(customAmount.replace(/[^\d]/g, '')).toLocaleString('en-NG') : ''}
                  onChange={(e) => {
                    setCustomAmount(e.target.value.replace(/[^\d]/g, ''))
                    setSelected(null)
                  }}
                  inputMode="numeric"
                  placeholder="Enter amount"
                  className="h-12 w-full bg-transparent text-xl font-bold text-[#07101f] outline-none placeholder:text-base placeholder:font-semibold placeholder:text-neutral-400"
                />
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2">
                {products.map((item, index) => {
                  const active = selected?.id === item.id || (!selected && customNaira === item.naira)
                  return (
                    <button
                      key={`${item.id}-${index}`}
                      type="button"
                      onClick={() => pickProduct(item)}
                      className={`bu-press rounded-2xl border px-1.5 py-2.5 text-center transition ${
                        active
                          ? 'border-[#0b1733] bg-[#0b1733] text-white shadow-sm'
                          : 'border-black/8 bg-white/90 text-[#07101f]'
                      }`}
                    >
                      <p className="text-xs font-bold sm:text-sm">{item.label}</p>
                    </button>
                  )
                })}
              </div>

              {showCashback ? (
                <p className="mt-3 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700">
                  You&apos;ll get ₦{formatBu(cashbackPreview)} cashback back to your wallet
                </p>
              ) : null}
            </div>
          ) : null}

          {cashbackToggle}

          {kind === 'airtime' ? null : (
            <div className="space-y-3">
              <div className="bu-glass-soft rounded-[26px] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                    Data plan
                  </p>
                  <span className="rounded-full bg-black/5 px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-[#0b1733]/75">
                    Min ₦{dataBounds.min.toLocaleString('en-NG')} – Max ₦{dataBounds.max.toLocaleString('en-NG')}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2 rounded-2xl border border-neutral-200/90 bg-white px-3.5 focus-within:border-[#2f7bff] focus-within:ring-2 focus-within:ring-[#2f7bff]/15">
                  <span className="text-xl font-bold text-neutral-400">₦</span>
                  <input
                    type="text"
                    readOnly
                    value={selected ? selected.naira.toLocaleString('en-NG') : ''}
                    placeholder="Pick a plan below"
                    className="h-12 w-full bg-transparent text-xl font-bold text-[#07101f] outline-none placeholder:text-base placeholder:font-semibold placeholder:text-neutral-400"
                  />
                  {selected && selected.kind === 'data' ? (
                    <span className="shrink-0 rounded-full bg-[#2f7bff]/10 px-2.5 py-1 text-xs font-bold text-[#1f5fd6]">
                      {selected.dataLabel}
                    </span>
                  ) : null}
                </div>

                {showCashback ? (
                  <p className="mt-3 rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700">
                    You&apos;ll get ₦{formatBu(cashbackPreview)} cashback back to your wallet
                  </p>
                ) : null}
              </div>

              {dataSections.map((section) => {
                const isHot = section.key === 'hot'
                return (
                  <section
                    key={section.key}
                    className={
                      isHot
                        ? 'bu-glass-soft space-y-2 rounded-[20px] p-3'
                        : 'space-y-2'
                    }
                  >
                    <div className="flex items-center gap-2">
                      {isHot ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#ff6b2c]/15 text-[#e85a1a]">
                          <Flame className="h-3 w-3" fill="currentColor" />
                        </span>
                      ) : null}
                      <p
                        className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${
                          isHot ? 'text-[#e85a1a]' : 'text-neutral-500'
                        }`}
                      >
                        {section.title}
                      </p>
                      <span className="h-px flex-1 bg-black/6" />
                    </div>

                    {isHot ? (
                      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {section.plans.map((plan, index) => (
                          <HotPlanCard
                            key={`${section.key}-${plan.item.id}-${index}`}
                            plan={plan}
                            active={selected?.id === plan.item.id}
                            onPick={() => pickProduct(plan.item)}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {section.plans.map((plan, index) => (
                          <PlanCard
                            key={`${section.key}-${plan.item.id}-${index}`}
                            plan={plan}
                            active={selected?.id === plan.item.id}
                            onPick={() => pickProduct(plan.item)}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                )
              })}
              <p className="text-center text-[11px] text-neutral-500">Select a plan, then tap Pay</p>
            </div>
          )}

          {/* Sticky Pay — always visible so PIN only opens after user confirms */}
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] px-4 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.75rem))]">
            <div className="pointer-events-auto mx-auto max-w-lg">
              <button
                type="button"
                disabled={!canPay}
                onClick={openPin}
                className="bu-press w-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] py-3.5 text-sm font-bold text-white shadow-[0_14px_34px_rgba(47,123,255,0.35)] disabled:opacity-40"
              >
                {canPay
                  ? `Pay ${payNaira.toLocaleString('en-NG')} ɃU${
                      showCashback ? ` · Get ₦${formatBu(cashbackPreview)} cashback` : ''
                    }`
                  : kind === 'airtime'
                    ? 'Select or enter an amount'
                    : 'Select a data plan'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {step === 'done' && receipt ? (
        <div className="bu-glass-soft space-y-3 rounded-[28px] p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#22c55e]/15 text-[#16a34a]">
            <Check className="h-7 w-7" strokeWidth={2.5} />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Paid</p>
          <h2 className="text-2xl font-bold text-[#07101f]">{receipt.label}</h2>
          <div className="flex items-center justify-center gap-2">
            <NetworkLogo networkId={receipt.network.toLowerCase()} className="h-8 w-8" />
            <p className="text-sm text-neutral-600">
              {receipt.network} · {receipt.phone}
            </p>
          </div>
          <p className="text-lg font-bold text-[#07101f]">{formatBu(receipt.bu)} ɃU</p>
          {receipt.cashbackBu > 0 ? (
            <p className="inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700">
              +{formatBu(receipt.cashbackBu)} ɃU cashback credited to your wallet
            </p>
          ) : null}
          <p className="break-all text-[11px] text-neutral-400">{receipt.reference}</p>
          <button
            type="button"
            onClick={onBack}
            className="bu-press mt-2 w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white"
          >
            Done
          </button>
        </div>
      ) : null}

      <PinPadModal
        open={pinOpen}
        tipKind="transaction"
        title="Confirm purchase"
        details={{
          recipient: phone || 'Mobile number',
          accountNumber: phone,
          networkId: network?.id,
          destination: selected
            ? `${network?.name ?? String(selected.network ?? '').toUpperCase()} · ${
                selected.kind === 'data' ? selected.dataLabel : selected.label
              }`
            : `${network?.name ?? title}${kind === 'airtime' ? ' · Custom' : ''}`,
          amount: showCashback
            ? `₦${formatBu(Math.round((payNaira - cashbackPreview) * 100) / 100)}`
            : `₦${payNaira.toLocaleString('en-NG')}`,
          amountHint: showCashback
            ? `${formatBu(Math.round((payNaira - cashbackPreview) * 100) / 100)} ɃU net · ₦${payNaira.toLocaleString('en-NG')} − ₦${formatBu(cashbackPreview)} cashback`
            : `${formatBu(payNaira)} ɃU · ${title}`,
        }}
        busy={pinBusy}
        error={pinError}
        onClose={() => setPinOpen(false)}
        onSubmit={(pin) => void pay(pin)}
      />
    </div>
  )
}

function Header({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">{title}</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#07101f]">Buy {title.toLowerCase()}</h1>
      </div>
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="bu-press inline-flex items-center gap-1 rounded-full bg-black/5 px-3 py-2 text-sm font-semibold text-[#0b1733]/80"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
      ) : null}
    </div>
  )
}

function HotPlanCard({
  plan,
  active,
  onPick,
}: {
  plan: ParsedDataPlan
  active: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={`bu-press relative w-[7.5rem] shrink-0 overflow-hidden rounded-[16px] border px-2.5 py-2.5 text-left transition ${
        active
          ? 'border-[#ff6b2c] bg-gradient-to-br from-[#fff4ee] to-[#ffe4d4] shadow-[0_8px_20px_rgba(232,90,26,0.16)]'
          : 'border-[#ff6b2c]/25 bg-gradient-to-br from-white to-[#fff7f2]'
      }`}
    >
      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#ff6b2c]/12 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#e85a1a]">
        <Flame className="h-2.5 w-2.5" fill="currentColor" />
        Hot
      </span>
      {active ? (
        <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#ff6b2c] text-white">
          <Check className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
      ) : null}
      <p className="mt-1.5 text-base font-bold leading-none tracking-tight text-[#07101f]">{plan.size}</p>
      <p className="mt-0.5 truncate text-[11px] font-medium text-[#0b1733]/55">{plan.validity}</p>
      <p className="mt-1.5 text-[13px] font-bold text-[#e85a1a]">₦{plan.item.naira.toLocaleString('en-NG')}</p>
    </button>
  )
}

function PlanCard({
  plan,
  active,
  onPick,
}: {
  plan: ParsedDataPlan
  active: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={`bu-press relative rounded-[16px] border px-2.5 py-2.5 text-left transition ${
        active
          ? 'border-[#2f7bff] bg-[#2f7bff]/10 shadow-[0_8px_18px_rgba(47,123,255,0.14)]'
          : 'border-black/8 bg-white/90'
      }`}
    >
      {active ? (
        <span className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-[#2f7bff] text-white">
          <Check className="h-2.5 w-2.5" strokeWidth={3} />
        </span>
      ) : null}
      <p className="pr-5 text-[15px] font-bold leading-none tracking-tight text-[#07101f]">{plan.size}</p>
      <p className="mt-0.5 truncate text-[11px] font-medium text-[#0b1733]/50">{plan.validity}</p>
      <p className="mt-1.5 text-[13px] font-bold text-[#1f5fd6]">₦{plan.item.naira.toLocaleString('en-NG')}</p>
    </button>
  )
}
