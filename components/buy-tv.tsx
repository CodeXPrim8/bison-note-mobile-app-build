'use client'

import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Tv } from 'lucide-react'
import { NetworkLogo } from '@/components/network-logo'
import { PinPadModal } from '@/components/pin-pad-modal'
import { TvProviderLogo } from '@/components/tv-provider-logo'
import { useAccount } from '@/components/account-store'
import { formatBu } from '@/lib/bu-rate'
import { TV_PROVIDERS, type TvBouquet, type TvProvider } from '@/lib/vtu/tv'
import { detectNetwork } from '@/lib/vtu/networks'

type Step = 'form' | 'bouquets' | 'done'

const fieldClass =
  'mt-2 w-full rounded-2xl border border-neutral-200/80 bg-secondary px-3.5 py-3.5 text-base font-semibold text-[#07101f] outline-none placeholder:text-neutral-400 focus:border-primary/35 focus:bg-white'

export default function BuyTv({ onBack }: { onBack?: () => void }) {
  const { buBalance, refreshWallet, applySpendBu } = useAccount()
  const vtuOpen =
    process.env.NEXT_PUBLIC_VTU_ENABLED === 'true' || process.env.NEXT_PUBLIC_VTU_ENABLED === '1'

  const [step, setStep] = useState<Step>('form')
  const [provider, setProvider] = useState<TvProvider>(TV_PROVIDERS[0])
  const [smartcard, setSmartcard] = useState('')
  const [phone, setPhone] = useState('')
  const [bouquets, setBouquets] = useState<TvBouquet[]>([])
  const [selected, setSelected] = useState<TvBouquet | null>(null)
  const [customerName, setCustomerName] = useState<string | null>(null)
  const [currentBouquet, setCurrentBouquet] = useState<string | null>(null)
  const [verifiedCard, setVerifiedCard] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)
  const [receipt, setReceipt] = useState<{
    label: string
    provider: string
    smartcard: string
    bu: number
    reference: string
  } | null>(null)

  const previewNetwork = useMemo(() => detectNetwork(phone), [phone])
  const canContinue = smartcard.trim().length >= 8 && phone.trim().length >= 10

  async function continueToBouquets() {
    setBusy(true)
    setMessage(null)
    try {
      const [verifyRes, bouquetRes] = await Promise.all([
        fetch('/api/vtu/tv/verify', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: provider.id, smartcard }),
        }),
        fetch('/api/vtu/tv/bouquets', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: provider.id }),
        }),
      ])
      const verifyJson = await verifyRes.json()
      const bouquetJson = await bouquetRes.json()
      if (!verifyJson.status) {
        setMessage(verifyJson.message ?? 'Could not verify smartcard')
        return
      }
      if (!bouquetJson.status) {
        setMessage(bouquetJson.message ?? 'Could not load packages')
        return
      }
      setCustomerName(verifyJson.data.customerName ? String(verifyJson.data.customerName) : null)
      setCurrentBouquet(verifyJson.data.currentBouquet ? String(verifyJson.data.currentBouquet) : null)
      setVerifiedCard(String(verifyJson.data.smartcard ?? smartcard))
      setBouquets((bouquetJson.data.bouquets ?? []) as TvBouquet[])
      setSelected(null)
      setStep('bouquets')
    } catch {
      setMessage('Could not load TV packages. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function pay(pin: string) {
    if (!selected) return
    setPinBusy(true)
    setPinError(null)
    try {
      const res = await fetch('/api/vtu/tv/purchase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: provider.id,
          smartcard: verifiedCard || smartcard,
          variation_code: selected.variationCode || selected.id,
          phone,
          customer_name: customerName,
          pin,
        }),
      })
      const json = await res.json()
      if (!json.status) {
        setPinError(json.message ?? 'Payment failed')
        return
      }
      setPinOpen(false)
      setReceipt({
        label: String(json.data.label),
        provider: String(json.data.provider_name || provider.name),
        smartcard: String(json.data.smartcard),
        bu: Number(json.data.bu),
        reference: String(json.data.reference),
      })
      setStep('done')
      applySpendBu(Number(json.data.bu), { refresh: true })
      void refreshWallet()
    } catch {
      setPinError('Payment failed. Try again.')
    } finally {
      setPinBusy(false)
    }
  }

  if (!vtuOpen) {
    return (
      <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
        <Header onBack={onBack} />
        <div className="bu-glass-soft rounded-[28px] p-5">
          <p className="text-sm leading-relaxed text-neutral-600">
            TV subscriptions with ɃU will open here once live network delivery is ready.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
      <Header onBack={onBack} />

      <div className="relative mb-5 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b1733] via-[#1a1848] to-[#8b5cf6] px-5 py-5 text-white shadow-[0_18px_40px_rgba(11,23,51,0.28)]">
        <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#ff2d95]/20 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-[#2f7bff]/25 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">Wallet</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatBu(buBalance)} ɃU</p>
            <p className="mt-1 text-xs text-white/65">1 ɃU = ₦1 · renew your package</p>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 backdrop-blur">
            <Tv className="h-5 w-5" />
          </span>
        </div>
      </div>

      {message ? (
        <p className="mb-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{message}</p>
      ) : null}

      {step === 'form' ? (
        <div className="space-y-4">
          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Provider</p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {TV_PROVIDERS.map((p) => {
                const active = provider.id === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProvider(p)
                      setSmartcard('')
                      setMessage(null)
                    }}
                    className={`bu-press flex items-center gap-2.5 rounded-2xl border px-3 py-3 text-left transition ${
                      active
                        ? 'border-[#2f7bff] bg-[#2f7bff]/10 shadow-[0_10px_22px_rgba(47,123,255,0.16)]'
                        : 'border-neutral-200/80 bg-white/80'
                    }`}
                  >
                    <TvProviderLogo providerId={p.id} className="h-10 w-10" />
                    <span className="text-sm font-bold text-[#07101f]">{p.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                {provider.accountLabel}
              </span>
              <input
                value={smartcard}
                onChange={(e) =>
                  setSmartcard(
                    provider.id === 'showmax'
                      ? e.target.value.replace(/[^\d+\s]/g, '').slice(0, 16)
                      : e.target.value.replace(/[^\d]/g, '').slice(0, 20),
                  )
                }
                inputMode={provider.id === 'showmax' ? 'tel' : 'numeric'}
                placeholder={provider.id === 'showmax' ? '0803 000 0000' : 'Smartcard number'}
                className={fieldClass}
              />
            </label>

            <label className="mt-4 block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Phone for receipt
              </span>
              <div className="relative mt-2">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="0803 000 0000"
                  className={`${fieldClass} !mt-0 pr-14`}
                />
                {previewNetwork ? (
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                    <NetworkLogo networkId={previewNetwork.id} className="h-9 w-9" />
                  </span>
                ) : null}
              </div>
            </label>

            <button
              type="button"
              disabled={busy || !canContinue}
              onClick={() => void continueToBouquets()}
              className="bu-press mt-5 w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white disabled:opacity-45"
            >
              {busy ? 'Loading…' : 'Continue'}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'bouquets' ? (
        <div className="space-y-4 pb-8">
          <div className="bu-glass-soft overflow-hidden rounded-[28px]">
            <div className="flex items-center gap-3 bg-gradient-to-r from-[#0b1733] to-[#3b1d6e] px-5 py-4 text-white">
              <TvProviderLogo providerId={provider.id} className="h-11 w-11" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">
                  {provider.name}
                </p>
                <p className="truncate text-lg font-bold tracking-tight">
                  {customerName || verifiedCard || smartcard}
                </p>
                {currentBouquet ? (
                  <p className="mt-0.5 truncate text-xs text-white/65">Current: {currentBouquet}</p>
                ) : null}
              </div>
            </div>
            <div className="px-5 py-3 text-sm text-neutral-600">
              Card · <span className="font-semibold text-[#07101f]">{verifiedCard || smartcard}</span>
            </div>
          </div>

          <button
            type="button"
            className="bu-press w-full rounded-full bg-black/5 py-3 text-sm font-semibold text-[#0b1733]/80"
            onClick={() => setStep('form')}
          >
            Change details
          </button>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
              Packages
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {bouquets.map((item) => {
                const active = selected?.id === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelected(item)}
                    className={`bu-press flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
                      active
                        ? 'border-[#2f7bff] bg-[#2f7bff]/10 shadow-[0_10px_22px_rgba(47,123,255,0.14)]'
                        : 'border-neutral-200/80 bg-white/85'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#07101f]">{item.name}</p>
                      <p className="mt-0.5 text-xs text-neutral-500">{provider.short} package</p>
                    </div>
                    <p className="shrink-0 text-sm font-bold text-[#07101f]">
                      ₦{item.naira.toLocaleString('en-NG')}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              setPinError(null)
              setPinOpen(true)
            }}
            className="bu-press w-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] py-3.5 text-sm font-bold text-white shadow-[0_14px_30px_rgba(47,123,255,0.28)] disabled:opacity-45"
          >
            Pay {selected ? `${selected.naira.toLocaleString('en-NG')} ɃU` : ''}
          </button>
        </div>
      ) : null}

      {step === 'done' && receipt ? (
        <div className="bu-glass-soft space-y-4 rounded-[28px] p-5 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
            <Check className="h-7 w-7" />
          </span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Paid</p>
            <h2 className="mt-1 text-2xl font-bold text-[#07101f]">{receipt.label}</h2>
            <div className="mt-2 flex items-center justify-center gap-2">
              <TvProviderLogo providerId={provider.id} className="h-8 w-8" />
              <p className="text-sm text-neutral-600">
                {receipt.provider} · {receipt.smartcard}
              </p>
            </div>
          </div>
          <p className="text-lg font-bold text-[#07101f]">{formatBu(receipt.bu)} ɃU</p>
          <p className="break-all text-[11px] text-neutral-400">{receipt.reference}</p>
          <button
            type="button"
            onClick={onBack}
            className="bu-press mt-1 w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white"
          >
            Done
          </button>
        </div>
      ) : null}

      <PinPadModal
        open={pinOpen}
        tipKind="transaction"
        title="Confirm TV purchase"
        details={{
          recipient: customerName || verifiedCard || smartcard,
          destination: `${provider.short} · ${selected?.name || 'Package'}`,
          amount: `₦${(selected?.naira ?? 0).toLocaleString('en-NG')}`,
          amountHint: `${formatBu(selected?.naira ?? 0)} ɃU · TV`,
        }}
        busy={pinBusy}
        error={pinError}
        onClose={() => setPinOpen(false)}
        onSubmit={(pin) => void pay(pin)}
      />
    </div>
  )
}

function Header({ onBack }: { onBack?: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">TV</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#07101f]">Buy subscription</h1>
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
