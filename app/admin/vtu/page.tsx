'use client'

import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, BadgePercent, Gift, Receipt, Smartphone, TrendingUp, Tv, Wallet, Wifi, Zap } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { AreaChart } from '@/components/web/area-chart'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'

type Product = 'airtime' | 'data' | 'electricity' | 'tv'
type Status = 'delivered' | 'refunded'

type Order = {
  reference: string
  created_at: string
  user_name: string
  user_phone: string | null
  product: Product
  provider: string
  recipient: string
  face: number
  commission: number
  commission_estimated: boolean
  cashback: number
  status: Status
  token: string | null
}

type VtuAdmin = {
  month_label: string
  totals: {
    sales: number
    orders: number
    refunded_orders: number
    commission: number
    commission_estimated: boolean
    cashback: number
  }
  vtpass: { naira: number | null; error: string | null }
  by_product: Array<{ product: Product; volume: number; orders: number; commission: number; cashback: number }>
  series: { days: string[]; sales: number[]; cashback: number[] }
  orders: Order[]
  window_days: number
}

const LOW_BALANCE_NAIRA = 10_000
const VTU_ADMIN_CACHE_KEY = 'bu_admin_vtu_v1'

function readCachedVtu(): VtuAdmin | null {
  try {
    const raw = sessionStorage.getItem(VTU_ADMIN_CACHE_KEY)
    return raw ? (JSON.parse(raw) as VtuAdmin) : null
  } catch {
    return null
  }
}

const PRODUCT_META: Record<Product, { label: string; Icon: typeof Smartphone; color: string }> = {
  airtime: { label: 'Airtime', Icon: Smartphone, color: 'text-sky-300' },
  data: { label: 'Data', Icon: Wifi, color: 'text-violet-300' },
  electricity: { label: 'Power', Icon: Zap, color: 'text-amber-300' },
  tv: { label: 'TV', Icon: Tv, color: 'text-pink-300' },
}

function formatWhen(iso: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  }).format(new Date(iso))
}

export default function AdminVtuPage() {
  const [data, setData] = useState<VtuAdmin | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [productFilter, setProductFilter] = useState<Product | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all')

  useEffect(() => {
    const cached = readCachedVtu()
    if (cached) setData(cached)
    adminFetch<VtuAdmin>('/api/admin/vtu')
      .then((fresh) => {
        setData(fresh)
        try {
          sessionStorage.setItem(VTU_ADMIN_CACHE_KEY, JSON.stringify(fresh))
        } catch {
          // Storage full or disabled; the live figures still render.
        }
      })
      .catch((err: Error) => {
        if (!cached) setError(err.message)
      })
  }, [])

  const filtered = useMemo(
    () =>
      (data?.orders ?? []).filter(
        (o) => (productFilter === 'all' || o.product === productFilter) && (statusFilter === 'all' || o.status === statusFilter),
      ),
    [data, productFilter, statusFilter],
  )

  if (error) {
    return <p className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">{error}</p>
  }
  if (!data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl border border-white/10 bg-card" />
        ))}
      </div>
    )
  }

  const { totals, vtpass } = data
  const net = Math.round((totals.commission - totals.cashback) * 100) / 100
  const lowBalance = vtpass.naira != null && vtpass.naira < LOW_BALANCE_NAIRA
  const estimatedNote = totals.commission_estimated ? ' (estimated)' : ''

  const showRefunded = () => {
    setProductFilter('all')
    setStatusFilter('refunded')
    document.getElementById('recent-vtu-orders')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const kpis: Array<{
    label: string
    value: string
    hint: string
    Icon: typeof Receipt
    warn?: boolean
    onClick?: () => void
  }> = [
    { label: `VTU sales (${data.month_label})`, value: formatNaira(totals.sales), hint: `${totals.orders} delivered orders`, Icon: Receipt },
    {
      label: 'VTpass wallet',
      value: vtpass.naira == null ? '—' : formatNaira(vtpass.naira),
      hint: vtpass.error ?? (lowBalance ? 'Low — top up VTpass soon' : 'Live VTpass balance'),
      Icon: Wallet,
      warn: lowBalance || vtpass.naira == null,
    },
    {
      label: 'Needs attention',
      value: `${totals.refunded_orders} orders`,
      hint: totals.refunded_orders ? 'Failed and refunded this month · tap to view' : 'No failed orders this month',
      Icon: AlertTriangle,
      warn: totals.refunded_orders > 0,
      onClick: totals.refunded_orders ? showRefunded : undefined,
    },
    {
      label: `Commission earned${estimatedNote}`,
      value: formatNaira(totals.commission),
      hint: totals.commission_estimated ? 'From VTpass rates · not yet recorded per sale' : 'From VTpass on every sale',
      Icon: BadgePercent,
    },
    { label: 'Cashback paid (2%)', value: formatNaira(totals.cashback), hint: 'Opt-in on Airtime · Data · Power', Icon: Gift },
    { label: 'Net VTU margin', value: formatNaira(net), hint: 'Commission minus cashback', Icon: TrendingUp },
  ]

  return (
    <div className="space-y-8">
      <div className="relative overflow-hidden rounded-[2rem] border border-amber-400/25 bg-[#121c32] p-6 md:p-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-amber-300">Super Admin</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight md:text-5xl">Bills &amp; VTU</h1>
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">
          Airtime, Data, Power, and TV sales through VTpass — volume, commission, 2% cashback payouts, failures, and your
          VTpass wallet in one place.
        </p>
      </div>

      {lowBalance ? (
        <div className="flex items-start gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <div>
            <p className="font-semibold">VTpass wallet is below {formatNaira(LOW_BALANCE_NAIRA)}</p>
            <p className="text-xs text-rose-200/80">
              Purchases will start failing when it runs out. Fund your VTpass wallet to keep Airtime, Data, Power, and TV live.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((item) => {
          const inner = (
            <>
              <div className={`flex items-center gap-2 ${item.warn ? 'text-rose-300' : 'text-amber-300'}`}>
                <item.Icon className="h-4 w-4" />
                <p className="text-xs uppercase tracking-wider">{item.label}</p>
              </div>
              <p className="mt-3 text-3xl font-bold">{item.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{item.hint}</p>
            </>
          )
          const cardClass = `h-full border-white/10 bg-card p-5 ${item.warn ? 'border-rose-400/40' : ''}`
          if (item.onClick) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="rounded-xl text-left transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
              >
                <Card className={cardClass}>{inner}</Card>
              </button>
            )
          }
          return (
            <Card key={item.label} className={cardClass}>
              {inner}
            </Card>
          )
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {data.by_product.map((row) => {
          const meta = PRODUCT_META[row.product]
          const margin = Math.round((row.commission - row.cashback) * 100) / 100
          return (
            <Card key={row.product} className="border-white/10 bg-card p-5">
              <div className={`flex items-center gap-2 ${meta.color}`}>
                <meta.Icon className="h-4 w-4" />
                <p className="text-sm font-semibold">{meta.label}</p>
              </div>
              <p className="mt-3 text-2xl font-bold">{formatNaira(row.volume)}</p>
              <p className="text-xs text-muted-foreground">{row.orders} orders</p>
              <div className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Commission{estimatedNote}</span>
                  <span className="text-emerald-300">+{formatNaira(row.commission)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cashback</span>
                  <span className="text-rose-300">−{formatNaira(row.cashback)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Margin</span>
                  <span className={margin >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{formatNaira(margin)}</span>
                </div>
              </div>
            </Card>
          )
        })}
      </div>

      <Card className="border-white/10 p-5">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Sales vs cashback</p>
        <h2 className="text-lg font-semibold">VTU volume · last 14 days</h2>
        <div className="mt-4">
          <AreaChart
            points={data.series.sales.length ? data.series.sales : [0]}
            secondary={data.series.cashback.length ? data.series.cashback : [0]}
            accent="#38bdf8"
            secondaryAccent="#f43f5e"
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Blue = VTU sales · Rose = 2% cashback paid</p>
      </Card>

      <Card id="recent-vtu-orders" className="border-white/10 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Orders · last {data.window_days} days</p>
            <h2 className="text-lg font-semibold">Recent VTU purchases</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'airtime', 'data', 'electricity', 'tv'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProductFilter(p)}
                className={`rounded-full border px-3 py-1 text-xs ${
                  productFilter === p ? 'border-amber-400/60 bg-amber-500/15 text-amber-200' : 'border-white/10 text-muted-foreground'
                }`}
              >
                {p === 'all' ? 'All products' : PRODUCT_META[p].label}
              </button>
            ))}
            <span className="mx-1 w-px bg-white/10" />
            {(['all', 'delivered', 'refunded'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-full border px-3 py-1 text-xs capitalize ${
                  statusFilter === s ? 'border-sky-400/60 bg-sky-500/15 text-sky-200' : 'border-white/10 text-muted-foreground'
                }`}
              >
                {s === 'all' ? 'Any status' : s === 'refunded' ? 'Failed · refunded' : s}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[860px] text-left text-xs">
            <thead className="bg-white/[0.03] text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">User</th>
                <th className="px-3 py-2 font-medium">Product</th>
                <th className="px-3 py-2 font-medium">Recipient</th>
                <th className="px-3 py-2 text-right font-medium">Amount</th>
                <th className="px-3 py-2 text-right font-medium">Commission</th>
                <th className="px-3 py-2 text-right font-medium">Cashback</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">VTpass ref / token</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => {
                const meta = PRODUCT_META[o.product]
                return (
                  <tr key={o.reference} className="border-t border-white/5">
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{formatWhen(o.created_at)}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium">{o.user_name}</span>
                      {o.user_phone ? <span className="block text-[11px] text-muted-foreground">{o.user_phone}</span> : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex items-center gap-1.5 ${meta.color}`}>
                        <meta.Icon className="h-3.5 w-3.5" />
                        {meta.label}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">{o.provider}</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px]">{o.recipient || '—'}</td>
                    <td className="px-3 py-2.5 text-right font-semibold">{formatNaira(o.face)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-300">
                      {o.commission ? `+${formatNaira(o.commission)}${o.commission_estimated ? '*' : ''}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right text-rose-300">{o.cashback ? `−${formatNaira(o.cashback)}` : '—'}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] ${
                          o.status === 'delivered'
                            ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                            : 'border-rose-400/30 bg-rose-500/10 text-rose-200'
                        }`}
                      >
                        {o.status === 'delivered' ? 'Delivered' : 'Failed · refunded'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">
                      {o.reference}
                      {o.token ? <span className="block text-amber-200">Token {o.token}</span> : null}
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">
                    No orders match these filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        {totals.commission_estimated ? (
          <p className="mt-2 text-[11px] text-muted-foreground">* Estimated from VTpass commission rates.</p>
        ) : null}
      </Card>
    </div>
  )
}
