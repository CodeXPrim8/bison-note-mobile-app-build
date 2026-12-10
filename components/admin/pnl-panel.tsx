'use client'

import { useEffect, useMemo, useState } from 'react'
import { Landmark, TrendingDown, TrendingUp, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { AreaChart, BarChart } from '@/components/web/area-chart'
import { adminFetch } from '@/components/admin/api'
import { formatNaira } from '@/lib/money'

export type PnLFocus = 'making' | 'losing' | 'net'

type PnLPayload = {
  period: string
  month: string | null
  label: string
  days: string[]
  totals: { earned: number; costs: number; net: number }
  series: { earned: number[]; costs: number[]; net: number[] }
  daily: Array<{ day: string; earned: number; costs: number; net: number }>
  months: Array<{ id: string; label: string; earned: number; costs: number; net: number; days: number }>
  explain: { making: string; losing: string; net: string }
}

const ROLLING = [
  { period: 'today', label: 'Today' },
  { period: '7d', label: '7 days' },
  { period: '14d', label: '14 days' },
  { period: '28d', label: '28 days' },
  { period: '30d', label: '30 days' },
] as const

function formatDay(iso: string) {
  try {
    return new Date(`${iso}T12:00:00.000Z`).toLocaleDateString('en-NG', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
  } catch {
    return iso
  }
}

function focusMeta(focus: PnLFocus) {
  if (focus === 'making') {
    return {
      title: 'Making',
      icon: TrendingUp,
      accent: '#34d399',
      pick: (row: { earned: number; costs: number; net: number }) => row.earned,
      series: (data: PnLPayload) => data.series.earned,
      total: (data: PnLPayload) => data.totals.earned,
      explain: (data: PnLPayload) => data.explain.making,
    }
  }
  if (focus === 'losing') {
    return {
      title: 'Losing',
      icon: TrendingDown,
      accent: '#f43f5e',
      pick: (row: { earned: number; costs: number; net: number }) => row.costs,
      series: (data: PnLPayload) => data.series.costs,
      total: (data: PnLPayload) => data.totals.costs,
      explain: (data: PnLPayload) => data.explain.losing,
    }
  }
  return {
    title: 'Net P&L',
    icon: Landmark,
    accent: '#fbbf24',
    pick: (row: { earned: number; costs: number; net: number }) => row.net,
    series: (data: PnLPayload) => data.series.net,
    total: (data: PnLPayload) => data.totals.net,
    explain: (data: PnLPayload) => data.explain.net,
  }
}

export function AdminPnLPanel({
  open,
  focus,
  onClose,
  onFocusChange,
}: {
  open: boolean
  focus: PnLFocus
  onClose: () => void
  onFocusChange?: (focus: PnLFocus) => void
}) {
  const [period, setPeriod] = useState<string>('month')
  const [month, setMonth] = useState<string | null>(null)
  const [data, setData] = useState<PnLPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    let inFlight = false
    const query =
      period === 'month'
        ? `/api/admin/pnl?period=month${month ? `&month=${encodeURIComponent(month)}` : ''}`
        : `/api/admin/pnl?period=${encodeURIComponent(period)}`

    const load = (showLoading: boolean) => {
      if (inFlight) return
      if (!showLoading && document.visibilityState === 'hidden') return
      inFlight = true
      if (showLoading) {
        setLoading(true)
        setError(null)
      }
      adminFetch<PnLPayload>(query)
        .then((payload) => {
          if (cancelled) return
          setData(payload)
          setError(null)
          // Only sync month id while browsing calendar months — never while on rolling windows.
          if (period === 'month' && payload.month) setMonth(payload.month)
        })
        .catch((err: Error) => {
          if (!cancelled && showLoading) setError(err.message)
        })
        .finally(() => {
          inFlight = false
          if (!cancelled) setLoading(false)
        })
    }

    load(true)
    const timer = window.setInterval(() => load(false), 6000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [open, period, month])

  const meta = useMemo(() => focusMeta(focus), [focus])
  if (!open) return null

  const Icon = meta.icon
  const total = data ? meta.total(data) : 0
  const series = data ? meta.series(data) : [0]
  const monthChips = data?.months ?? []

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center sm:items-center">
      <button type="button" aria-label="Close P&L" className="absolute inset-0 bg-black/85" onClick={onClose} />
      <Card className="relative z-10 max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-[28px] border-white/15 bg-[#0b1220] p-5 text-white sm:rounded-[28px] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-amber-300">
              <Icon className="h-4 w-4" />
              <p className="text-xs uppercase tracking-[0.22em]">{meta.title}</p>
            </div>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">{data?.label || 'Loading…'}</h2>
            <p className="mt-2 max-w-xl text-sm text-white/70">{data ? meta.explain(data) : 'Loading breakdown…'}</p>
          </div>
          <Button type="button" variant="ghost" size="icon" className="text-white/80" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {(
            [
              ['making', 'Making'],
              ['losing', 'Losing'],
              ['net', 'Net P&L'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onFocusChange?.(id)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                focus === id ? 'bg-amber-400 text-neutral-950' : 'bg-[#1a2740] text-white/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {ROLLING.map((item) => (
            <button
              key={item.period}
              type="button"
              onClick={() => {
                setPeriod(item.period)
                setMonth(null)
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                period === item.period ? 'bg-white text-neutral-950' : 'bg-[#1a2740] text-white/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {monthChips.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPeriod('month')
                setMonth(item.id)
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                period === 'month' && (month || data?.month) === item.id
                  ? 'bg-[#2f7bff] text-white'
                  : 'bg-[#1a2740] text-white/80'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error ? <p className="mt-4 text-sm text-rose-300">{error}</p> : null}
        {loading && !data ? <p className="mt-4 text-sm text-white/60">Loading history…</p> : null}

        {data ? (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Card className="border-white/15 bg-[#121c32] p-4">
                <p className="text-[11px] uppercase tracking-wider text-emerald-300">Making</p>
                <p className="mt-2 text-xl font-bold">{formatNaira(data.totals.earned)}</p>
              </Card>
              <Card className="border-white/15 bg-[#121c32] p-4">
                <p className="text-[11px] uppercase tracking-wider text-rose-300">Losing</p>
                <p className="mt-2 text-xl font-bold">{formatNaira(data.totals.costs)}</p>
              </Card>
              <Card className="border-white/15 bg-[#121c32] p-4">
                <p className="text-[11px] uppercase tracking-wider text-amber-300">Net P&L</p>
                <p className="mt-2 text-xl font-bold">{formatNaira(data.totals.net)}</p>
                <p className="mt-1 text-xs text-white/55">Making − Losing</p>
              </Card>
            </div>

            <Card className="mt-4 border-white/15 bg-[#121c32] p-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-white/55">{meta.title} over time</p>
                  <p className="mt-1 text-2xl font-bold">{formatNaira(total)}</p>
                </div>
                <p className="text-xs text-white/55">{data.days.length} day{data.days.length === 1 ? '' : 's'}</p>
              </div>
              <div className="mt-4">
                {focus === 'net' ? (
                  <AreaChart
                    points={data.series.earned}
                    secondary={data.series.costs}
                    accent="#34d399"
                    secondaryAccent="#f43f5e"
                  />
                ) : (
                  <BarChart values={series.length ? series : [0]} accent={meta.accent} />
                )}
              </div>
              {focus === 'net' ? (
                <p className="mt-2 text-xs text-white/55">Green = making · Rose = losing · Net is making minus losing</p>
              ) : null}
            </Card>

            <Card className="mt-4 border-white/15 bg-[#121c32] p-4">
              <p className="text-xs uppercase tracking-wider text-white/55">Daily history</p>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                {data.daily.map((row) => (
                  <div
                    key={row.day}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b1220] px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium">{formatDay(row.day)}</p>
                      <p className="text-[11px] text-white/55">{row.day}</p>
                    </div>
                    <p className="text-sm font-semibold tabular-nums">{formatNaira(meta.pick(row))}</p>
                  </div>
                ))}
              </div>
            </Card>
          </>
        ) : null}
      </Card>
    </div>
  )
}
