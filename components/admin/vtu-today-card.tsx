'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Receipt } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'
import { adminAppPath } from '@/lib/admin/path'

const VTU_ADMIN_CACHE_KEY = 'bu_admin_vtu_v1'
const LOW_BALANCE_NAIRA = 10_000

type VtuSummary = {
  totals: { today_sales: number; today_orders: number }
  vtpass?: { naira: number | null; error: string | null }
}

let inflight: Promise<VtuSummary> | null = null

function readCached(): VtuSummary | null {
  try {
    const raw = sessionStorage.getItem(VTU_ADMIN_CACHE_KEY)
    return raw ? (JSON.parse(raw) as VtuSummary) : null
  } catch {
    return null
  }
}

function fetchSummary(): Promise<VtuSummary> {
  if (!inflight) {
    inflight = adminFetch<VtuSummary>('/api/admin/vtu')
      .then((data) => {
        try {
          sessionStorage.setItem(VTU_ADMIN_CACHE_KEY, JSON.stringify(data))
        } catch {
          // Storage full or disabled.
        }
        return data
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

function useVtuSummary() {
  const [summary, setSummary] = useState<VtuSummary | null>(null)

  useEffect(() => {
    let cancelled = false
    const cached = readCached()
    if (cached?.totals) setSummary(cached)
    fetchSummary()
      .then((data) => {
        if (!cancelled) setSummary(data)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  return summary
}

export function AdminVtpassLowBalanceBanner() {
  const summary = useVtuSummary()
  const naira = summary?.vtpass?.naira ?? null
  if (naira == null || naira >= LOW_BALANCE_NAIRA) return null

  return (
    <Link
      href={adminAppPath('vtu')}
      className="flex items-start justify-between gap-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100 transition hover:border-rose-400/50 hover:bg-rose-500/15"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
        <div>
          <p className="font-semibold">
            VTpass wallet is below {formatNaira(LOW_BALANCE_NAIRA)} ({formatNaira(naira)} left)
          </p>
          <p className="text-xs text-rose-200/80">
            Purchases will start failing when it runs out. Fund your VTpass wallet to keep Airtime, Data, Power, and TV live.
          </p>
        </div>
      </div>
      <span className="shrink-0 text-xs text-rose-200">Bills &amp; VTU →</span>
    </Link>
  )
}

export function AdminVtuTodayCard() {
  const summary = useVtuSummary()
  const today = summary ? { sales: summary.totals.today_sales, orders: summary.totals.today_orders } : null

  return (
    <Link href={adminAppPath('vtu')} className="block max-w-sm">
      <Card className="border-white/10 bg-card p-5 transition hover:border-amber-400/40 hover:bg-[#16233b]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-amber-300">
            <Receipt className="h-4 w-4" />
            <p className="text-xs uppercase tracking-wider">VTU sales today</p>
          </div>
          <span className="text-xs text-sky-300">Open Bills &amp; VTU →</span>
        </div>
        <p className="mt-3 text-3xl font-bold">{today ? formatNaira(today.sales) : '—'}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {today ? `${today.orders} orders · Airtime · Data · Power · TV` : 'Loading…'}
        </p>
      </Card>
    </Link>
  )
}
