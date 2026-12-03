'use client'

import { useMemo, useState } from 'react'
import { ArrowLeft, Check, Globe2, Mail, Phone, Wifi } from 'lucide-react'
import { PinPadModal } from '@/components/pin-pad-modal'
import { useAccount } from '@/components/account-store'
import { formatBu } from '@/lib/bu-rate'
import { INTERNET_PROVIDERS, type InternetProvider } from '@/lib/vtu/internet'

type Step = 'form' | 'plans' | 'done'
type Plan = { id: string; name: string; naira: number; variationCode: string }
type SmileAccount = { accountId: string; friendlyName: string }

export default function BuyInternet({ onBack }: { onBack?: () => void }) {
  const { buBalance, refreshWallet, applySpendBu } = useAccount()
  const vtuOpen =
    process.env.NEXT_PUBLIC_VTU_ENABLED === 'true' || process.env.NEXT_PUBLIC_VTU_ENABLED === '1'

  const [provider, setProvider] = useState<InternetProvider>(INTERNET_PROVIDERS[0])
  const [step, setStep] = useState<Step>('form')
  const [account, setAccount] = useState('')
  const [phone, setPhone] = useState('')
  const [amount, setAmount] = useState('')
  const [plans, setPlans] = useState<Plan[]>([])
  const [smileAccounts, setSmileAccounts] = useState<SmileAccount[]>([])
  const [selectedAccount, setSelectedAccount] = useState<string | null>(null)
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null)
  const [customerName, setCustomerName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [pinOpen, setPinOpen] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinBusy, setPinBusy] = useState(false)
  const [receipt, setReceipt] = useState<{ label: string; detail: string; bu: number; reference: string } | null>(
    null,
  )

  const naira = useMemo(() => {
    const n = Number(amount.replace(/[^\d]/g, ''))
    return Number.isFinite(n) ? n : 0
  }, [amount])

  const canContinue = account.trim().length >= 2 && phone.trim().length >= 10
  const canPaySmile = Boolean(selectedPlan && selectedAccount)
  const canPayAmount = naira >= 50
  const payNaira = provider.id === 'smile-direct' ? selectedPlan?.naira ?? 0 : naira

  async function continueNext() {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/vtu/internet/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: provider.id, account }),
      })
      const json = await res.json()
      if (!json.status) {
        setMessage(json.message ?? 'Could not verify account')
        return
      }
      if (provider.id === 'smile-direct') {
        setCustomerName(json.data.customerName ? String(json.data.customerName) : null)
        setSmileAccounts((json.data.accounts ?? []) as SmileAccount[])
        setSelectedAccount(json.data.accounts?.[0]?.accountId ? String(json.data.accounts[0].accountId) : null)
        setPlans((json.data.plans ?? []) as Plan[])
        setSelectedPlan(null)
        setStep('plans')
      } else {
        setCustomerName(json.data.customerName ? String(json.data.customerName) : null)
        if (json.data.soft && json.data.message) {
          setMessage(String(json.data.message))
        }
        setStep('plans')
      }
    } catch {
      setMessage('Could not continue. Try again.')
    } finally {
      setBusy(false)
    }
  }

  async function pay(pin: string) {
    setPinBusy(true)
    setPinError(null)
    try {
      const body: Record<string, unknown> = {
        provider: provider.id,
        account,
        phone,
        pin,
        customer_name: customerName,
      }
      if (provider.id === 'smile-direct') {
        body.smile_account_id = selectedAccount
        body.variation_code = selectedPlan?.variationCode || selectedPlan?.id
      } else {
        body.amount_naira = naira
      }
      const res = await fetch('/api/vtu/internet/purchase', {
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
        detail: String(json.data.account_id || json.data.username || account),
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

  function openPin() {
    setMessage(null)
    setPinError(null)
    setPinOpen(true)
  }

  if (!vtuOpen) {
    return (
      <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
        <Header onBack={onBack} />
        <div className="bu-glass-soft rounded-[28px] p-5">
          <p className="text-sm leading-relaxed text-neutral-600">
            Internet top-ups with ɃU will open here once live network delivery is ready.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="bu-user-shell mx-auto min-h-full max-w-lg px-4 pb-28 pt-4">
      <Header onBack={onBack} />

      <div className="relative mb-5 overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0b1733] via-[#142a56] to-[#2f7bff] px-5 py-5 text-white shadow-[0_18px_40px_rgba(11,23,51,0.28)]">
        <div className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-[#22e0ff]/22 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-[#8b5cf6]/22 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/55">Wallet</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatBu(buBalance)} ɃU</p>
            <p className="mt-1 text-xs text-white/65">1 ɃU = ₦1 · top up broadband</p>
          </div>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/12 backdrop-blur">
            <Wifi className="h-5 w-5" />
          </span>
        </div>
      </div>

      {message ? (
        <p className="mb-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-medium text-red-600">{message}</p>
      ) : null}

      {step === 'form' ? (
        <div className="space-y-4">
          {INTERNET_PROVIDERS.length > 1 ? (
            <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">Provider</p>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {INTERNET_PROVIDERS.map((p) => {
                  const active = provider.id === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProvider(p)
                        setAccount('')
                        setMessage(null)
                      }}
                      className={`bu-press rounded-[22px] border px-3 py-3.5 text-left transition ${
                        active
                          ? 'border-[#2f7bff] bg-[#2f7bff] text-white shadow-[0_10px_22px_rgba(47,123,255,0.28)]'
                          : 'border-black/8 bg-white/90 text-[#07101f]'
                      }`}
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/5">
                        <Globe2 className={`h-4 w-4 ${active ? 'text-white' : 'text-[#1f5fd6]'}`} />
                      </span>
                      <p className="mt-2 text-sm font-bold">{p.name}</p>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          <div className="bu-glass-soft rounded-[28px] p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2f7bff]/12 text-[#1f5fd6]">
                <Globe2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Provider</p>
                <p className="text-base font-bold text-[#07101f]">{provider.name}</p>
              </div>
            </div>

            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                {provider.accountLabel}
              </span>
              <div className="relative mt-2">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder={provider.id === 'smile-direct' ? 'email@example.com' : 'username or email'}
                  className="w-full rounded-2xl border border-black/8 bg-white py-4 pl-11 pr-4 text-base font-semibold text-[#07101f] outline-none ring-[#2f7bff]/30 focus:ring-2"
                />
              </div>
            </label>

            <label className="mt-4 block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                Phone for receipt
              </span>
              <div className="relative mt-2">
                <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  inputMode="tel"
                  placeholder="0803 000 0000"
                  className="w-full rounded-2xl border border-black/8 bg-white py-4 pl-11 pr-4 text-base font-semibold tracking-wide text-[#07101f] outline-none ring-[#2f7bff]/30 focus:ring-2"
                />
              </div>
            </label>

            <button
              type="button"
              disabled={busy || !canContinue}
              onClick={() => void continueNext()}
              className="bu-press mt-5 w-full rounded-full bg-[#0b1733] py-3.5 text-sm font-bold text-white disabled:opacity-45"
            >
              {busy ? 'Checking account…' : 'Find packages'}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'plans' ? (
        <div className="space-y-4 pb-28">
          <div className="bu-glass-soft flex items-center justify-between gap-3 rounded-[24px] px-4 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2f7bff]/12 text-[#1f5fd6]">
                <Globe2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Account</p>
                <p className="truncate text-base font-bold text-[#07101f]">{customerName || account}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-neutral-500">{account}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">ISP</p>
              <p className="text-base font-bold text-[#1f5fd6]">{provider.short}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="bu-press rounded-full bg-black/5 px-3 py-1.5 text-xs font-semibold text-[#0b1733]/75"
              onClick={() => {
                setStep('form')
                setSelectedPlan(null)
                setMessage(null)
              }}
            >
              Change details
            </button>
          </div>

          {provider.id === 'smile-direct' ? (
            <>
              {smileAccounts.length > 1 ? (
                <div className="bu-glass-soft rounded-[24px] p-4">
                  <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
                    Smile account
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {smileAccounts.map((a) => {
                      const active = selectedAccount === a.accountId
                      return (
                        <button
                          key={`${a.accountId}-${a.friendlyName}`}
                          type="button"
                          onClick={() => setSelectedAccount(a.accountId)}
                          className={`bu-press relative rounded-[18px] border px-3.5 py-3 text-left transition ${
                            active
                              ? 'border-[#2f7bff] bg-[#2f7bff]/10 shadow-[0_10px_22px_rgba(47,123,255,0.16)]'
                              : 'border-black/8 bg-white/90'
                          }`}
                        >
                          {active ? (
                            <span className="absolute right-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#2f7bff] text-white">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          ) : null}
                          <p className="pr-7 text-sm font-bold text-[#07101f]">{a.friendlyName}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-neutral-500">{a.accountId}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
                  Packages
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  {plans.map((item) => {
                    const active = selectedPlan?.id === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedPlan(item)}
                        className={`bu-press relative rounded-[22px] border px-4 py-3.5 text-left transition ${
                          active
                            ? 'border-[#2f7bff] bg-[#2f7bff]/12 shadow-[0_10px_24px_rgba(47,123,255,0.16)]'
                            : 'border-black/8 bg-white/90'
                        }`}
                      >
                        {active ? (
                          <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-[#2f7bff] text-white">
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        ) : null}
                        <p className="pr-8 text-[15px] font-bold text-[#07101f]">{item.name}</p>
                        <p className="mt-1.5 text-sm font-bold text-[#1f5fd6]">
                          ₦{item.naira.toLocaleString('en-NG')}
                          <span className="ml-1.5 text-xs font-semibold text-neutral-500">
                            · {item.naira.toLocaleString('en-NG')} ɃU
                          </span>
                        </p>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-3 text-center text-[11px] text-neutral-500">Select a package, then tap Pay</p>
              </div>

              <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] px-4 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.75rem))]">
                <div className="pointer-events-auto mx-auto max-w-lg">
                  <button
                    type="button"
                    disabled={!canPaySmile}
                    onClick={openPin}
                    className="bu-press w-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] py-3.5 text-sm font-bold text-white shadow-[0_14px_34px_rgba(47,123,255,0.35)] disabled:opacity-40"
                  >
                    {canPaySmile
                      ? `Pay ${payNaira.toLocaleString('en-NG')} ɃU`
                      : 'Select a package'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="bu-glass-soft rounded-[24px] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-500">Amount</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-lg font-bold text-neutral-400">₦</span>
                  <input
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    inputMode="numeric"
                    placeholder="1000"
                    className="w-full rounded-2xl border border-black/8 bg-white px-3 py-3 text-lg font-bold outline-none focus:border-[#2f7bff]"
                  />
                </div>
                <p className="mt-1.5 text-xs text-neutral-500">Min ₦50 · funds SMSclone units</p>
              </div>

              <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] px-4 pb-[max(5.5rem,calc(env(safe-area-inset-bottom)+4.75rem))]">
                <div className="pointer-events-auto mx-auto max-w-lg">
                  <button
                    type="button"
                    disabled={!canPayAmount}
                    onClick={openPin}
                    className="bu-press w-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#8b5cf6] py-3.5 text-sm font-bold text-white shadow-[0_14px_34px_rgba(47,123,255,0.35)] disabled:opacity-40"
                  >
                    {canPayAmount ? `Pay ${naira.toLocaleString('en-NG')} ɃU` : 'Enter an amount'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      ) : null}

      {step === 'done' && receipt ? (
        <div className="bu-glass-soft space-y-3 rounded-[28px] p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#22c55e]/15 text-[#16a34a]">
            <Check className="h-7 w-7" strokeWidth={2.5} />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Paid</p>
          <h2 className="text-2xl font-bold text-[#07101f]">{receipt.label}</h2>
          <p className="text-sm text-neutral-600">
            {provider.short} · {receipt.detail}
          </p>
          <p className="text-lg font-bold text-[#07101f]">{formatBu(receipt.bu)} ɃU</p>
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
        title={`Confirm ${provider.short}`}
        details={{
          recipient: customerName || account,
          destination: provider.name,
          amount: `₦${payNaira.toLocaleString('en-NG')}`,
          amountHint: `${formatBu(payNaira)} ɃU`,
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
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#1f5fd6]">Internet</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#07101f]">Top up broadband</h1>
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
