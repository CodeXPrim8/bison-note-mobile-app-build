'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Receipt } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'
import { adminAppPath } from '@/lib/admin/path'

const VTU_ADMIN_CACHE_KEY = 'bu_admin_vtu_v1'

type VtuTotals = { totals: { today_sales: number; today_orders: number } }

export function AdminVtuTodayCard() {
  const [today, setToday] = useState<{ sales: number; orders: number } | null>(null)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(VTU_ADMIN_CACHE_KEY)
      const cached = raw ? (JSON.parse(raw) as VtuTotals) : null
      if (cached?.totals) setToday({ sales: cached.totals.today_sales, orders: cached.totals.today_orders })
    } catch {
      // Ignore a bad cache entry; live figures load below.
    }
    adminFetch<VtuTotals>('/api/admin/vtu')
      .then((data) => {
        setToday({ sales: data.totals.today_sales, orders: data.totals.today_orders })
        try {
          sessionStorage.setItem(VTU_ADMIN_CACHE_KEY, JSON.stringify(data))
        } catch {
          // Storage full or disabled.
        }
      })
      .catch(() => undefined)
  }, [])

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
