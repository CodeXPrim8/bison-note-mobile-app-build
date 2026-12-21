'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Users, Wallet, Landmark, TrendingUp, Banknote, TrendingDown, Activity, CircleDollarSign } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AreaChart, BarChart } from '@/components/web/area-chart'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'
import { AdminPnLPanel, type PnLFocus } from '@/components/admin/pnl-panel'
import { AdminVtpassLowBalanceBanner, AdminVtuTodayCard } from '@/components/admin/vtu-today-card'
import { adminAppPath } from '@/lib/admin/path'

type Overview = {
  generated_at?: string
  senders?: SenderPreview[]
  viewer: string
  rate: number
  settings: { bu_naira_value: number; withdrawal_mode: string }
  paystack?: {
    ready: boolean
    naira: number | null
    currency: string
    error: string | null
  }
  totals: {
    users: number
    circulation: number
    circulation_bu: number
    deposits: number
    paystack_payouts?: number
    withdrawals: number
    pending_withdrawals: number
    pending_naira: number
    events: number
    public_events: number
    suspended: number
    ads_live: number
    organiser_naira: number
    affiliate_naira: number
    ticket_naira: number
    earned: number
    costs: number
    net: number
    pnl_label?: string
    pnl_month?: string
    earned_14d?: number
    costs_14d?: number
    net_14d?: number
  }
  series: {
    days: string[]
    deposits: number[]
    withdrawals: number[]
    tickets: number[]
    organiser: number[]
    affiliate: number[]
    earned: number[]
    costs: number[]
    net: number[]
  }
}

const LINKS = [
  { href: adminAppPath('threats'), label: 'Threat Intel', hint: 'Decoy /admin honeypot incidents' },
  { href: adminAppPath('users'), label: 'Users', hint: 'Lookup, edit, suspend, delete' },
  { href: adminAppPath('mail'), label: 'Mail', hint: 'Email one user or everyone at once' },
  { href: adminAppPath('activity'), label: 'Activity', hint: 'Who sends the most ɃU' },
  { href: adminAppPath('events'), label: 'Events', hint: 'Unpublish parties, freeze organisers' },
  { href: adminAppPath('withdrawals'), label: 'Withdrawals', hint: 'Approve, reject, auto or manual' },
  { href: adminAppPath('vtu'), label: 'Bills & VTU', hint: 'Airtime, Data, Power, TV sales' },
  { href: adminAppPath('ads'), label: 'Adverts', hint: 'App and website placements' },
  { href: adminAppPath('rates'), label: 'ɃU rate & fees', hint: 'FX, Squad fees, free quota' },
  { href: adminAppPath('money'), label: 'Money', hint: 'Making, losing, circulation' },
]

type SenderPreview = {
  user_id: string
  name: string
  phone: string | null
  send_count: number
  total_bu: number
  total_naira?: number
  active_days: number
}

const CACHE_KEY = 'bu-admin-command-center'
const LIVE_MS = 4000

function readCachedCenter(): { data: Overview; senders: SenderPreview[] } | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { data?: Overview; senders?: SenderPreview[] }
    if (!parsed?.data?.totals) return null
    return { data: parsed.data, senders: parsed.senders ?? parsed.data.senders ?? [] }
  } catch {
    return null
  }
}

function writeCachedCenter(data: Overview, senders: SenderPreview[]) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ data, senders }))
  } catch {
    // Storage can be full or blocked; live data still renders.
  }
}

function samePayload(left: unknown, right: unknown) {
  return JSON.stringify(left) === JSON.stringify(right)
}

function sameOverview(left: Overview | null, right: Overview) {
  if (!left) return false
  const { generated_at: _leftAt, ...leftRest } = left
  const { generated_at: _rightAt, ...rightRest } = right
  return samePayload(leftRest, rightRest)
}

export default function SuperAdminPage() {
  const [data, setData] = useState<Overview | null>(null)
  const [senders, setSenders] = useState<SenderPreview[]>([])
  const [error, setError] = useState<string | null>(null)
  const [pnlFocus, setPnlFocus] = useState<PnLFocus | null>(null)
  const dataRef = useRef<Overview | null>(null)
  const sendersRef = useRef<SenderPreview[]>([])

  useEffect(() => {
    dataRef.current = data
  }, [data])

  useEffect(() => {
    sendersRef.current = senders
  }, [senders])

  useLayoutEffect(() => {
    const cached = readCachedCenter()
    if (!cached) return
    setData(cached.data)
    setSenders(cached.senders)
    dataRef.current = cached.data
    sendersRef.current = cached.senders
  }, [])

  useEffect(() => {
    let cancelled = false
    let inFlight = false
    let timer = 0

    const apply = (overview: Overview) => {
      const nextSenders = overview.senders ?? sendersRef.current
      if (!sameOverview(dataRef.current, overview)) setData(overview)
      if (!samePayload(sendersRef.current, nextSenders)) setSenders(nextSenders)
      setError(null)
      writeCachedCenter(overview, nextSenders)
    }

    const load = async (quiet: boolean) => {
      if (cancelled || inFlight) return
      if (quiet && document.visibilityState === 'hidden') return
      inFlight = true
      try {
        const overview = await adminFetch<Overview>('/api/admin/overview')
        if (cancelled) return
        if (overview.senders) {
          apply(overview)
          return
        }
        const activity = await adminFetch<{ senders: SenderPreview[] }>(
          '/api/admin/activity/senders?days=30&limit=5',
        ).catch(() => ({ senders: sendersRef.current }))
        if (cancelled) return
        apply({ ...overview, senders: activity.senders ?? [] })
      } catch (err) {
        if (cancelled) return
        if (!quiet || !dataRef.current) setError(err instanceof Error ? err.message : 'Could not load command center')
      } finally {
        inFlight = false
      }
    }

    void load(false)
    timer = window.setInterval(() => void load(true), LIVE_MS)

    const refreshNow = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    document.addEventListener('visibilitychange', refreshNow)
    window.addEventListener('focus', refreshNow)
    window.addEventListener('online', refreshNow)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshNow)
      window.removeEventListener('focus', refreshNow)
      window.removeEventListener('online', refreshNow)
    }
  }, [])

  if (error && !data) {
    return (
      <div className="mx-auto max-w-lg space-y-3">
        <h1 className="text-3xl font-bold">Super Admin</h1>
        <p className="text-muted-foreground">{error}</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="space-y-6" aria-busy="true" aria-live="polite">
        <div className="rounded-[2rem] border border-amber-400/25 bg-[#121c32] p-6 md:p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-amber-300">Super Admin</p>
          <h1 className="mt-2 text-4xl font-bold tracking-tight md:text-5xl">Command center</h1>
          <p className="mt-3 text-sm text-muted-foreground">Loading live figures…</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-28 animate-pulse rounded-xl border border-white/10 bg-card" />
          ))}
        </div>
      </div>
    )
  }

  const earned = data.totals.earned ?? 0
  const costs = data.totals.costs ?? 0
  const net = data.totals.net ?? earned - costs
  const earned14 = data.totals.earned_14d ?? earned
  const costs14 = data.totals.costs_14d ?? costs
  const net14 = data.totals.net_14d ?? earned14 - costs14
  const earnedSeries = data.series.earned ?? []
  const costsSeries = data.series.costs ?? []

  const paystackPayouts = data.totals.paystack_payouts ?? 0
  const pnlLabel = data.totals.pnl_label || 'This month'

  const kpis: Array<{
    label: string
    value: string
    hint: string
    icon: typeof Wallet
    focus?: PnLFocus
  }> = [
    { label: 'Money in circulation', value: formatNaira(data.totals.circulation), hint: `${Math.round(data.totals.circulation_bu).toLocaleString()} ɃU`, icon: Wallet },
    {
      label: 'Settlement balance',
      value: data.paystack?.naira == null ? '—' : formatNaira(data.paystack.naira),
      hint: data.paystack?.error ?? 'Live Transfers wallet',
      icon: Banknote,
    },
    {
      label: 'Paid to banks (Paystack)',
      value: formatNaira(paystackPayouts),
      hint: 'All-time successful sends to withdrawal banks',
      icon: CircleDollarSign,
    },
    {
      label: `Making (${pnlLabel})`,
      value: formatNaira(earned),
      hint: 'Tap for history · fees · spread · ticket take',
      icon: TrendingUp,
      focus: 'making',
    },
    {
      label: `Losing (${pnlLabel})`,
      value: formatNaira(costs),
      hint: 'Tap for history · Paystack transfer + stamp',
      icon: TrendingDown,
      focus: 'losing',
    },
    {
      label: `Net P&L (${pnlLabel})`,
      value: formatNaira(net),
      hint: net >= 0 ? 'Tap for history · Making minus Losing' : 'Tap for history · costs beat income',
      icon: Landmark,
      focus: 'net',
    },
  ]

  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-[2rem] border border-amber-400/25 bg-[#121c32] p-6 md:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-amber-300">Super Admin</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight md:text-5xl">Command center</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
          Signed in as {data.viewer}. You control users, events, money, withdrawals, adverts, and the ɃU-to-naira rate.
          1 ɃU = ₦{data.rate.toLocaleString('en-NG')} · withdrawals {data.settings.withdrawal_mode}.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {LINKS.map((item) => (
            <Button key={item.href} asChild variant="outline" size="sm">
              <Link href={item.href}>{item.label}</Link>
            </Button>
          ))}
        </div>
      </div>

      <AdminVtpassLowBalanceBanner />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((item) => {
          const clickable = Boolean(item.focus)
          const body = (
            <>
              <div className="flex items-center gap-2 text-amber-300">
                <item.icon className="h-4 w-4" />
                <p className="text-xs uppercase tracking-wider">{item.label}</p>
              </div>
              <p className="mt-3 text-3xl font-bold">{item.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
            </>
          )
          if (!clickable || !item.focus) {
            return (
              <Card key={item.label} className="border-white/10 bg-card p-5">
                {body}
              </Card>
            )
          }
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => setPnlFocus(item.focus!)}
              className="rounded-xl text-left transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
            >
              <Card className="border-white/10 bg-card p-5">{body}</Card>
            </button>
          )
        })}
      </div>

      <AdminVtuTodayCard />

      <AdminPnLPanel
        open={pnlFocus != null}
        focus={pnlFocus || 'making'}
        onClose={() => setPnlFocus(null)}
        onFocusChange={setPnlFocus}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-white/10 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Making vs losing</p>
              <h2 className="text-lg font-semibold">Platform P&L · last 14 days</h2>
            </div>
            <TrendingUp className="h-4 w-4 text-emerald-300" />
          </div>
          <div className="mt-4">
            <AreaChart
              points={earnedSeries.length ? earnedSeries : [0]}
              secondary={costsSeries.length ? costsSeries : [0]}
              accent="#34d399"
              secondaryAccent="#f43f5e"
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Green = making (fees & spread) · Rose = losing (Paystack costs) · Net {formatNaira(net14)}
            {' · '}Making {formatNaira(earned14)} · Losing {formatNaira(costs14)}
          </p>
        </Card>
        <Card className="border-white/10 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Deposits vs withdrawals</p>
              <h2 className="text-lg font-semibold">Cash movement · last 14 days</h2>
            </div>
            <Users className="h-4 w-4 text-amber-300" />
          </div>
          <div className="mt-4">
            <AreaChart points={data.series.deposits} secondary={data.series.withdrawals} accent="#34d399" secondaryAccent="#f43f5e" />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Green = deposits · Rose = withdrawals</p>
        </Card>
      </div>

      <Card className="border-white/10 p-5">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Ticket split</p>
        <h2 className="text-lg font-semibold">Organiser vs affiliate</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <AreaChart points={data.series.organiser} secondary={data.series.affiliate} accent="#f59e0b" secondaryAccent="#34d399" />
          <BarChart values={data.series.tickets} accent="#f59e0b" />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Volume {formatNaira(data.totals.ticket_naira)} · Users {data.totals.users.toLocaleString()} · Pending payouts{' '}
          {formatNaira(data.totals.pending_naira)}
        </p>
      </Card>

      <Card className="border-white/10 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Power users</p>
            <h2 className="text-lg font-semibold">Top movers · last 30 days</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ranked by total volume (peer ɃU + send-to-bank).
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href={adminAppPath('activity')}>
              <Activity className="mr-2 h-4 w-4" />
              Full ranking
            </Link>
          </Button>
        </div>
        {senders.length ? (
          <div className="mt-4 divide-y divide-white/5">
            {senders.map((row, index) => (
              <Link
                key={row.user_id}
                href={adminAppPath(`users/${row.user_id}`)}
                className="flex items-center justify-between gap-3 py-3 transition hover:text-amber-300"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    <span className="mr-2 font-mono text-xs text-muted-foreground">#{index + 1}</span>
                    {row.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {row.phone || '—'} · {row.active_days} active day{row.active_days === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold">{row.send_count} moves</p>
                  <p className="text-xs text-muted-foreground">
                    {typeof row.total_naira === 'number'
                      ? formatNaira(row.total_naira)
                      : `${row.total_bu.toLocaleString('en-NG', { maximumFractionDigits: 2 })} ɃU`}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">No outbound moves in the last 30 days yet.</p>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Public events live</p>
          <p className="mt-2 text-3xl font-bold">{data.totals.public_events}</p>
          <p className="text-xs text-muted-foreground">{data.totals.events} total events</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Live adverts</p>
          <p className="mt-2 text-3xl font-bold">{data.totals.ads_live}</p>
          <Button asChild variant="ghost" className="mt-2 px-0">
            <Link href={adminAppPath('ads')}>Manage placements</Link>
          </Button>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Paid to banks · all time</p>
          <p className="mt-2 text-3xl font-bold">{formatNaira(paystackPayouts)}</p>
          <p className="text-xs text-muted-foreground">
            Last 14d withdrawals {formatNaira(data.totals.withdrawals)} · deposits {formatNaira(data.totals.deposits)}
          </p>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-2xl border border-white/10 bg-card p-5 transition hover:border-amber-400/40 hover:bg-[#16233b]"
          >
            <p className="font-semibold">{item.label}</p>
            <p className="mt-1 text-sm text-muted-foreground">{item.hint}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
