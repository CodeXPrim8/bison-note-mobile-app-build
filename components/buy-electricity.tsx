'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  Heart,
  Home,
  Pencil,
  X,
  Zap,
} from 'lucide-react'
import { NetworkLogo } from '@/components/network-logo'
import { PinPadModal } from '@/components/pin-pad-modal'
import { useAccount } from '@/components/account-store'
import { formatBu } from '@/lib/bu-rate'
import {
  ELECTRICITY_DISCOS,
  findElectricityDisco,
  type ElectricityDisco,
  type ElectricityMeterType,
} from '@/lib/vtu/electricity'
import { detectNetwork } from '@/lib/vtu/networks'
import {
  METER_LABEL_PRESETS,
  parseElectricityHistoryDescription,
  pushPowerHistory,
  readPowerHistory,
  readSavedMeters,
  removeSavedMeter,
  upsertSavedMeter,
  type PowerHistoryEntry,
  type SavedMeter,
} from '@/lib/vtu/saved-meters'

type Step = 'form' | 'confirm' | 'done'

const AMOUNTS = [1000, 2000, 3000, 5000, 10000]

const fieldClass =
  'mt-2 w-full rounded-2xl border border-neutral-200/80 bg-secondary px-3.5 py-3.5 text-base font-semibold text-[#07101f] outline-none placeholder:text-neutral-400 focus:border-primary/35 focus:bg-white'

function labelIcon(label: string) {
  const key = label.toLowerCase()
  if (key.includes('office')) return Building2
  if (key.includes('father') || key.includes('mother') || key.includes('house')) return Heart
  return Home
}

function formatWhen(ts: number) {
  try {
    return new Date(ts).toLocaleString('en-NG', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function BuyElectricity({ onBack }: { onBack?: () => void }) {
  const { userId, buBalance, refreshWallet, applySpendBu } = useAccount()
  const vtuOpen =
    process.env.NEXT_PUBLIC_VTU_ENABLED === 'true' || process.env.NEXT_PUBLIC_VTU_ENABLED === '1'

  const [step, setStep] = useState<Step>('form')
  const [disco, setDisco] = useState<ElectricityDisco>(ELECTRICITY_DISCOS[0])
  const [meterType, setMeterType] = useState<ElectricityMeterType>('prepaid')
  const [meterNumber, setMeterNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [customerName, setCustomerName] = useState<string | null>(null)
  const [address, setAddress] = useState<string | null>(null)
  const [verifiedMeter, setVerifiedMeter] = useState<string | null>(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [labelPreset, setLabelPreset] = useState<string | null>(null)
  const [customLabel, setCustomLabel] = useState('')
  const [saveMeter, setSaveMeter] = useState(true)
  const [claimCashback, setClaimCashback] = useState(false)
  const [savedMeters, setSavedMeters] = useState<SavedMeter[]>([])
  const [history, setHistory] = useState<PowerHistoryEntry[]>([])
  const [receipt, setReceipt] = useState<{
    label: string
    disco: string
    meter: string
    bu: number
    cashbackBu: number
    reference: string
    token: string | null
    units: string | null
  } | null>(null)

  const naira = useMemo(() => {
    const n = Number(amount.replace(/[^\d]/g, ''))
    return Number.isFinite(n) ? n : 0
  }, [amount])
  const cashbackPreview = useMemo(() => (naira >= 1000 ? Math.round(naira * 0.02 * 100) / 100 : 0), [naira])
  const previewNetwork = useMemo(() => detectNetwork(phone), [phone])
  const canVerify = meterNumber.length >= 8 && naira >= 1000 && naira <= 100000

  const meterNickname = useMemo(() => {
    if (labelPreset === 'Custom') return customLabel.trim()
    return (labelPreset || '').trim()
  }, [labelPreset, customLabel])

  useEffect(() => {
    let cancelled = false
    const formatLocal = (raw: string) => {
      const digits = raw.replace(/\D/g, '')
      if (digits.startsWith('234') && digits.length >= 13) return `0${digits.slice(3, 13)}`
      if (digits.length === 10 && /^[789]/.test(digits)) return `0${digits}`
      return digits.slice(0, 11)
    }
    const applyDefault = (raw: string) => {
      const local = formatLocal(raw)
      if (!local || cancelled) return
      setPhone((current) => (current.trim() ? current : local))
    }
    try {
      const cached =
        typeof window !== 'undefined' ? window.sessionStorage.getItem('bu_login_phone') || '' : ''
      if (cached) applyDefault(cached)
    } catch {
      // ignore
    }
    fetch('/api/me?boot=1', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.json().catch(() => null))
      .then((json) => {
        const profile = json?.data?.profile as { phone_e164?: string; phone?: string } | null
        const fromMe = String(json?.data?.phone || profile?.phone_e164 || profile?.phone || '')
        if (fromMe) applyDefault(fromMe)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!userId) {
      setSavedMeters([])
      setHistory([])
      return
    }
    setSavedMeters(readSavedMeters(userId))
    setHistory(readPowerHistory(userId))
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    fetch('/api/wallet?history=1&limit=80&lite=1', { credentials: 'include', cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => null)
        if (!json?.status || cancelled) return
        const rows = (json.data?.transactions ?? []) as Array<Record<string, unknown>>
        const local = readPowerHistory(userId)
        const localRefs = new Set(local.map((row) => row.reference))
        const fromWallet: PowerHistoryEntry[] = []
        for (const row of rows) {
          const description = String(row.description ?? '')
          const parsed = parseElectricityHistoryDescription(description)
          if (!parsed) continue
          const reference = String(row.reference ?? row.id ?? '')
          if (!reference || localRefs.has(reference)) continue
          const discoMatch =
            ELECTRICITY_DISCOS.find((d) => d.short.toUpperCase() === parsed.discoShort) || null
          if (!discoMatch) continue
          const saved = readSavedMeters(userId).find(
            (m) => m.discoId === discoMatch.id && m.meterNumber === parsed.meterNumber,
          )
          fromWallet.push({
            id: reference,
            label: saved?.label ?? null,
            discoId: discoMatch.id,
            discoShort: discoMatch.short,
            meterType: saved?.meterType ?? 'prepaid',
            meterNumber: parsed.meterNumber,
            phone: saved?.phone,
            amount: Math.abs(Number(row.amount) || 0),
            token: null,
            units: null,
            reference,
            createdAt: Date.parse(String(row.created_at ?? '')) || Date.now(),
          })
        }
        if (!cancelled) {
          setHistory(
            [...local, ...fromWallet]
              .sort((a, b) => b.createdAt - a.createdAt)
              .slice(0, 40),
          )
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [userId])

  function applySavedMeter(meter: SavedMeter) {
    const nextDisco = findElectricityDisco(meter.discoId)
    if (nextDisco) setDisco(nextDisco)
    setMeterType(meter.meterType)
    setMeterNumber(meter.meterNumber)
    if (meter.phone) setPhone(meter.phone)
    setLabelPreset(
      (METER_LABEL_PRESETS as readonly string[]).includes(meter.label) ? meter.label : 'Custom',
    )
    if (!(METER_LABEL_PRESETS as readonly string[]).includes(meter.label)) {
      setCustomLabel(meter.label)
    } else {
      setCustomLabel('')
    }
    setSaveMeter(true)
    setMessage(null)
    setStep('form')
  }

  function applyHistory(entry: PowerHistoryEntry) {
    const nextDisco = findElectricityDisco(entry.discoId)
    if (nextDisco) setDisco(nextDisco)
    setMeterType(entry.meterType)
    setMeterNumber(entry.meterNumber)
    if (entry.phone) setPhone(entry.phone)
    if (entry.amount > 0) setAmount(String(entry.amount))
    if (entry.label) {
      setLabelPreset(
        (METER_LABEL_PRESETS as readonly string[]).includes(entry.label) ? entry.label : 'Custom',
      )
      setCustomLabel(
        (METER_LABEL_PRESETS as readonly string[]).includes(entry.label) ? '' : entry.label,
      )
      setSaveMeter(true)
    }
    setMessage(null)
    setStep('form')
  }

  async function verify() {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/vtu/electricity/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disco: disco.id,
          meter_number: meterNumber,
          meter_type: meterType,
        }),
      })
      const json = await res.json()
      if (!json.status) {
        setMessage(json.message ?? 'Could not verify meter')
        return
      }
      setCustomerName(json.data.customerName ? String(json.data.customerName) : null)
      setAddress(json.data.address ? String(json.data.address) : null)
      setVerifiedMeter(String(json.data.meterNumber ?? meterNumber))
      setStep('confirm')
    } catch {
      setMessage('Could not verify meter. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function pay(pin: string) {
    setPinBusy(true)
    setPinError(null)
    try {
      const res = await fetch('/api/vtu/electricity/purchase', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          disco: disco.id,
          meter_number: verifiedMeter || meterNumber,
          meter_type: meterType,
          amount_naira: naira,
          phone: phone.trim() || undefined,
          customer_name: customerName,
          claim_cashback: claimCashback,
          pin,
        }),
      })
      const json = await res.json()
      if (!json.status) {
        setPinError(json.message ?? 'Payment failed')
        return
      }

      const paidMeter = String(json.data.meter_number || verifiedMeter || meterNumber)
      const paidToken = json.data.token ? String(json.data.token) : null
      const paidUnits = json.data.units ? String(json.data.units) : null
      const paidRef = String(json.data.reference)

      if (userId && saveMeter && meterNickname) {
        setSavedMeters(
          upsertSavedMeter(userId, {
            label: meterNickname,
            discoId: disco.id,
            meterType,
            meterNumber: paidMeter,
            phone,
          }),
        )
      }

      if (userId) {
        setHistory(
          pushPowerHistory(userId, {
            label: meterNickname || null,
            discoId: disco.id,
            discoShort: disco.short,
            meterType,
            meterNumber: paidMeter,
            phone,
            amount: naira,
            token: paidToken,
            units: paidUnits,
            reference: paidRef,
          }),
        )
      }

      setPinOpen(false)
      setReceipt({
        label: String(json.data.label),
        disco: String(json.data.disco_name || disco.name),
        meter: paidMeter,
        bu: Number(json.data.bu),
        cashbackBu: Number(json.data.cashback_bu || 0),
        reference: paidRef,
        token: paidToken,
        units: paidUnits,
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

  async function copyToken(token?: string | null) {
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  if (!vtuOpen) {
    return (
      <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
        <Header onBack={onBack} />
        <div className="bu-glass-soft rounded-[28px] p-5">
          <p className="text-sm leading-relaxed text-neutral-600">
            Electricity bill payments with ɃU will open here once live network delivery is ready.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
      <Header onBack={onBack} />

      <div className="relative mb-5 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b1733] via-[#142a56] to-[#2f7bff] px-5 py-5 text-white shadow-[0_18px_40px_rgba(11,23,51,0.28)]">
        <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#fbbf24]/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-[#22e0ff]/20 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">Wallet</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatBu(buBalance)} ɃU</p>
            <p className="mt-1 text-xs text-white/65">1 ɃU = ₦1 · power your meter</p>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 backdrop-blur">
            <Zap className="h-5 w-5 text-[#fbbf24]" />
          </span>
        </div>
      </div>

      {message ? (
        <p className="mb-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{message}</p>
      ) : null}

      {step === 'form' ? (
        <div className="space-y-4">
          {savedMeters.length > 0 ? (
            <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Saved meters
              </p>
              <div className="mt-3 -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {savedMeters.map((meter) => {
                  const Icon = labelIcon(meter.label)
                  const active =
                    meter.meterNumber === meterNumber.replace(/\D/g, '') && meter.discoId === disco.id
                  return (
                    <div key={meter.id} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => applySavedMeter(meter)}
                        className={`bu-press w-[9.4rem] rounded-[22px] border px-3.5 py-3 text-left transition ${
                          active
                            ? 'border-[#2f7bff] bg-[#2f7bff]/10 shadow-[0_10px_22px_rgba(47,123,255,0.16)]'
                            : 'border-black/8 bg-white/90'
                        }`}
                      >
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#2f7bff]/12 text-[#1f5fd6]">
                          <Icon className="h-4 w-4" />
                        </span>
                        <p className="mt-2 truncate text-[14px] font-bold text-[#07101f]">{meter.label}</p>
                        <p className="mt-0.5 text-[11px] font-medium text-neutral-500">
                          {findElectricityDisco(meter.discoId)?.short || 'Disco'} ·{' '}
                          {meter.meterType}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-[#0b1733]/55">
                          •••• {meter.meterNumber.slice(-4)}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${meter.label}`}
                        onClick={() => {
                          if (!userId) return
                          setSavedMeters(removeSavedMeter(userId, meter.id))
                        }}
                        className="bu-press absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-neutral-400 shadow ring-1 ring-black/8 hover:text-red-500"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Disco</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {ELECTRICITY_DISCOS.map((d) => {
                const active = disco.id === d.id
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDisco(d)}
                    className={`bu-press rounded-2xl border px-2 py-2.5 text-center transition ${
                      active
                        ? 'border-[#2f7bff] bg-[#2f7bff] text-white shadow-[0_10px_22px_rgba(47,123,255,0.28)]'
                        : 'border-neutral-200/80 bg-white/80 text-[#0b1733]'
                    }`}
                  >
                    <span className="block text-[11px] font-bold tracking-wide">{d.short}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-2.5 text-xs font-medium text-neutral-500">{disco.name}</p>
          </div>

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Meter type</p>
            <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-black/[0.04] p-1.5">
              {(['prepaid', 'postpaid'] as ElectricityMeterType[]).map((type) => {
                const active = meterType === type
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setMeterType(type)}
                    className={`bu-press rounded-xl px-3 py-2.5 text-sm font-bold capitalize transition ${
                      active ? 'bg-white text-[#0b1733] shadow-sm' : 'text-neutral-500'
                    }`}
                  >
                    {type}
                  </button>
                )
              })}
            </div>

            <label className="mt-4 block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Meter number
              </span>
              <input
                value={meterNumber}
                onChange={(e) => setMeterNumber(e.target.value.replace(/\D/g, '').slice(0, 20))}
                inputMode="numeric"
                placeholder="Meter / account number"
                className={fieldClass}
              />
            </label>

            <label className="mt-4 block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Phone for receipt (optional)
              </span>
              <div className="relative mt-2">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="Defaults to your Bucks number"
                  className={`${fieldClass} !mt-0 pr-14`}
                />
                {previewNetwork ? (
                  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
                    <NetworkLogo networkId={previewNetwork.id} className="h-9 w-9" />
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-xs text-neutral-500">
                Edit to send to someone else.
              </p>
            </label>
          </div>

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Label this meter
              </p>
              <Pencil className="h-3.5 w-3.5 text-neutral-400" />
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              Save it as Home, Office, or a custom name like Father&apos;s house.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {METER_LABEL_PRESETS.map((preset) => {
                const active = labelPreset === preset
                const Icon = labelIcon(preset)
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setLabelPreset(preset)
                      setSaveMeter(true)
                    }}
                    className={`bu-press inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-[12px] font-bold transition ${
                      active
                        ? 'border-[#2f7bff] bg-[#2f7bff] text-white'
                        : 'border-black/8 bg-white text-[#0b1733]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {preset}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  setLabelPreset('Custom')
                  setSaveMeter(true)
                }}
                className={`bu-press rounded-full border px-3 py-2 text-[12px] font-bold transition ${
                  labelPreset === 'Custom'
                    ? 'border-[#2f7bff] bg-[#2f7bff] text-white'
                    : 'border-black/8 bg-white text-[#0b1733]'
                }`}
              >
                Custom
              </button>
            </div>
            {labelPreset === 'Custom' ? (
              <input
                value={customLabel}
                onChange={(e) => setCustomLabel(e.target.value.slice(0, 40))}
                placeholder="e.g. Shop, Auntie's house"
                className={fieldClass}
              />
            ) : null}
            <label className="mt-3 flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={saveMeter}
                onChange={(e) => setSaveMeter(e.target.checked)}
                className="h-4 w-4 rounded border-neutral-300 text-[#2f7bff] focus:ring-[#2f7bff]"
              />
              <span className="text-sm font-medium text-[#0b1733]/75">
                Save this meter{meterNickname ? ` as “${meterNickname}”` : ' for next time'}
              </span>
            </label>
          </div>

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Amount</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {AMOUNTS.map((n) => {
                const active = naira === n
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAmount(String(n))}
                    className={`bu-press rounded-2xl border px-2 py-3 text-sm font-bold transition ${
                      active
                        ? 'border-[#0b1733] bg-[#0b1733] text-white'
                        : 'border-neutral-200/80 bg-white text-[#0b1733]'
                    }`}
                  >
                    ₦{n.toLocaleString('en-NG')}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-2xl border border-neutral-200/80 bg-secondary px-3.5 focus-within:border-primary/35 focus-within:bg-white">
              <span className="text-lg font-bold text-neutral-400">₦</span>
              <input
                type="text"
                value={amount ? Number(amount.replace(/[^\d]/g, '')).toLocaleString('en-NG') : ''}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))}
                inputMode="numeric"
                placeholder="Custom amount"
                className="h-12 w-full bg-transparent text-base font-bold text-[#07101f] outline-none placeholder:font-semibold placeholder:text-neutral-400"
              />
            </div>
            <p className="mt-2 text-xs text-neutral-500">₦1,000 – ₦100,000 · paid from your ɃU wallet</p>

            <button
              type="button"
              role="switch"
              aria-checked={claimCashback}
              onClick={() => setClaimCashback((prev) => !prev)}
              className={`bu-press mt-3 flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition ${
                claimCashback
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-black/8 bg-white/80'
              }`}
            >
              <div>
                <p className="text-xs font-bold text-[#07101f]">Earn 2% cashback on this purchase</p>
                <p className="mt-0.5 text-[11px] font-medium text-neutral-600">
                  {claimCashback
                    ? cashbackPreview > 0
                      ? `You'll get ₦${formatBu(cashbackPreview)} cashback back to your wallet`
                      : '2% cashback enabled for this purchase'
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
          </div>

          <button
            type="button"
            disabled={busy || !canVerify}
            onClick={() => void verify()}
            className="bu-press w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white disabled:opacity-45"
          >
            {busy ? 'Verifying…' : 'Verify meter'}
          </button>

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Power history
              </p>
              <span className="text-[11px] font-medium text-neutral-400">{history.length} recent</span>
            </div>
            {history.length === 0 ? (
              <p className="mt-3 text-sm text-neutral-500">
                Your electricity payments will show up here for quick refill.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {history.slice(0, 12).map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => applyHistory(entry)}
                    className="bu-press flex w-full items-start gap-3 rounded-[20px] border border-black/6 bg-white/90 px-3.5 py-3 text-left"
                  >
                    <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fbbf24]/15 text-[#d97706]">
                      <Zap className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-[14px] font-bold text-[#07101f]">
                          {entry.label || `${entry.discoShort} meter`}
                        </p>
                        <p className="shrink-0 text-[13px] font-bold text-[#07101f]">
                          ₦{entry.amount.toLocaleString('en-NG')}
                        </p>
                      </div>
                      <p className="mt-0.5 text-[12px] text-neutral-500">
                        {entry.discoShort} · {entry.meterType} · •••• {entry.meterNumber.slice(-4)}
                      </p>
                      <p className="mt-0.5 text-[11px] text-neutral-400">{formatWhen(entry.createdAt)}</p>
                      {entry.token ? (
                        <p className="mt-1 truncate font-mono text-[11px] text-amber-700/80">
                          Token {entry.token}
                        </p>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {step === 'confirm' ? (
        <div className="space-y-4">
          <div className="bu-glass-soft overflow-hidden rounded-[28px]">
            <div className="bg-gradient-to-r from-[#0b1733] to-[#1a3a7a] px-5 py-4 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/55">
                {meterNickname || 'Customer'}
              </p>
              <p className="mt-1 text-xl font-bold tracking-tight">{customerName || 'Verified meter'}</p>
              {address ? <p className="mt-1 text-sm text-white/70">{address}</p> : null}
            </div>
            <div className="space-y-3 px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Disco</span>
                <span className="rounded-full bg-[#2f7bff]/10 px-3 py-1 text-sm font-bold text-[#1f5fd6]">
                  {disco.short}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Meter</span>
                <span className="text-sm font-bold text-[#07101f]">
                  {meterType} · {verifiedMeter || meterNumber}
                </span>
              </div>
              {meterNickname && saveMeter ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">
                    Save as
                  </span>
                  <span className="text-sm font-bold text-[#1f5fd6]">{meterNickname}</span>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3 border-t border-black/5 pt-3">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-500">Pay</span>
                <span className="text-lg font-bold text-[#07101f]">₦{naira.toLocaleString('en-NG')}</span>
              </div>
              {claimCashback && cashbackPreview > 0 ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 px-3 py-2">
                  <span className="text-xs font-semibold text-emerald-800">2% Cashback</span>
                  <span className="text-sm font-bold text-emerald-700">
                    You&apos;ll get ₦{formatBu(cashbackPreview)} back
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={claimCashback}
            onClick={() => setClaimCashback((prev) => !prev)}
            className={`bu-press flex w-full items-center justify-between gap-3 rounded-[22px] border px-4 py-3.5 text-left transition ${
              claimCashback
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-black/8 bg-white/85'
            }`}
          >
            <div>
              <p className="text-sm font-bold text-[#07101f]">Earn 2% cashback on this purchase</p>
              <p className="mt-0.5 text-xs text-neutral-600">
                {claimCashback
                  ? `+${formatBu(Math.round(naira * 0.02 * 100) / 100)} ɃU will be credited to your wallet`
                  : `Tap to opt in · get +${formatBu(Math.round(naira * 0.02 * 100) / 100)} ɃU back`}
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

          <button
            type="button"
            className="bu-press w-full rounded-full bg-black/5 py-3 text-sm font-semibold text-[#0b1733]/80"
            onClick={() => setStep('form')}
          >
            Change details
          </button>
          <button
            type="button"
            onClick={() => {
              setPinError(null)
              setPinOpen(true)
            }}
            className="bu-press w-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] py-3.5 text-sm font-bold text-white shadow-[0_14px_30px_rgba(47,123,255,0.28)]"
          >
            Pay {naira.toLocaleString('en-NG')} ɃU
            {claimCashback && cashbackPreview > 0 ? ` · Get ₦${formatBu(cashbackPreview)} cashback` : ''}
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
            <h2 className="mt-1 text-2xl font-bold text-[#07101f]">
              {meterNickname ? `${meterNickname} · ` : ''}
              {receipt.label}
            </h2>
            <p className="mt-1 text-sm text-neutral-600">
              {receipt.disco} · {receipt.meter}
            </p>
          </div>
          {receipt.token ? (
            <div className="rounded-2xl border border-[#fbbf24]/30 bg-[#fff8e8] px-4 py-4 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-700/80">Token</p>
                <button
                  type="button"
                  onClick={() => void copyToken(receipt.token)}
                  className="bu-press inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-bold text-[#0b1733]"
                >
                  <Copy className="h-3 w-3" />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-2 break-all font-mono text-lg font-bold tracking-wide text-[#07101f]">
                {receipt.token}
              </p>
              {receipt.units ? <p className="mt-1 text-xs text-neutral-500">{receipt.units}</p> : null}
            </div>
          ) : null}
          <p className="text-lg font-bold text-[#07101f]">{formatBu(receipt.bu)} ɃU</p>
          {receipt.cashbackBu > 0 ? (
            <p className="inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700">
              +{formatBu(receipt.cashbackBu)} ɃU cashback credited to your wallet
            </p>
          ) : null}
          <p className="break-all text-[11px] text-neutral-400">{receipt.reference}</p>
          <button
            type="button"
            onClick={() => {
              setStep('form')
              setReceipt(null)
              setVerifiedMeter(null)
              setCustomerName(null)
              setAddress(null)
              setClaimCashback(false)
            }}
            className="bu-press w-full rounded-full bg-black/5 py-3 text-sm font-semibold text-[#0b1733]/80"
          >
            Pay another meter
          </button>
          <button
            type="button"
            onClick={onBack}
            className="bu-press w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white"
          >
            Done
          </button>
        </div>
      ) : null}

      <PinPadModal
        open={pinOpen}
        tipKind="transaction"
        title="Confirm electricity"
        details={{
          recipient: meterNickname || customerName || verifiedMeter || meterNumber,
          destination: `${disco.short} · ${meterType}`,
          accountNumber: verifiedMeter || meterNumber,
          amount:
            claimCashback && cashbackPreview > 0
              ? `₦${formatBu(Math.round((naira - cashbackPreview) * 100) / 100)}`
              : `₦${naira.toLocaleString('en-NG')}`,
          amountHint:
            claimCashback && cashbackPreview > 0
              ? `${formatBu(Math.round((naira - cashbackPreview) * 100) / 100)} ɃU net · ₦${naira.toLocaleString('en-NG')} − ₦${formatBu(cashbackPreview)} cashback`
              : `${formatBu(naira)} ɃU · Electricity`,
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
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Electricity</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#07101f]">Pay bill</h1>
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
