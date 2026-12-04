'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Activity } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'
import { adminAppPath } from '@/lib/admin/path'

type SenderRow = {
  user_id: string
  name: string
  phone: string | null
  email: string | null
  send_count: number
  peer_count: number
  bank_count: number
  peer_bu: number
  peer_naira: number
  bank_bu: number
  bank_naira: number
  total_bu: number
  total_naira: number
  today_bu: number
  today_naira: number
  active_days: number
  last_sent_at: string | null
}

type ActivityPayload = {
  window_days: number
  scanned: number
  matched: number
  totals: {
    peer_naira: number
    bank_naira: number
    total_naira: number
    today_naira: number
  }
  senders: SenderRow[]
}

const WINDOWS = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 14, label: '14 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const

function formatWhen(iso: string | null) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-NG', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function volumeCell(bu: number, naira: number) {
  return (
    <>
      <p className="font-semibold">{bu.toLocaleString('en-NG', { maximumFractionDigits: 2 })} ɃU</p>
      <p className="text-xs text-muted-foreground">{formatNaira(naira)}</p>
    </>
  )
}

export default function AdminActivityPage() {
  const [days, setDays] = useState<number>(30)
  const [data, setData] = useState<ActivityPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    adminFetch<ActivityPayload>(`/api/admin/activity/senders?days=${days}&limit=50`)
      .then((payload) => {
        if (!cancelled) setData(payload)
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [days])

  const top = data?.senders?.[0] ?? null
  const windowLabel = days === 1 ? 'today' : `last ${days}d`

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-300">Engagement</p>
        <h1 className="mt-1 text-3xl font-bold">Who moves ɃU most</h1>
        <p className="text-sm text-muted-foreground">
          Volume is total money moved out: peer ɃU sends <span className="text-foreground/80">and</span> send-to-bank.
          Ranked by total volume in the selected window.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {WINDOWS.map((item) => (
          <Button
            key={item.days}
            size="sm"
            variant={days === item.days ? 'default' : 'outline'}
            onClick={() => setDays(item.days)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {data?.totals ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="border-white/10 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Today (WAT)</p>
            <p className="mt-1 text-2xl font-bold">{formatNaira(data.totals.today_naira)}</p>
            <p className="text-xs text-muted-foreground">Across listed users · midnight Lagos</p>
          </Card>
          <Card className="border-white/10 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Peer volume · {windowLabel}</p>
            <p className="mt-1 text-2xl font-bold">{formatNaira(data.totals.peer_naira)}</p>
            <p className="text-xs text-muted-foreground">Transfers, tips, sprays</p>
          </Card>
          <Card className="border-white/10 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Bank volume · {windowLabel}</p>
            <p className="mt-1 text-2xl font-bold">{formatNaira(data.totals.bank_naira)}</p>
            <p className="text-xs text-muted-foreground">Send to bank / withdrawals</p>
          </Card>
          <Card className="border-amber-400/20 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-amber-300">Total volume · {windowLabel}</p>
            <p className="mt-1 text-2xl font-bold">{formatNaira(data.totals.total_naira)}</p>
            <p className="text-xs text-muted-foreground">Peer + bank</p>
          </Card>
        </div>
      ) : null}

      {top ? (
        <Card className="border-amber-400/20 bg-card p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-amber-500/15 p-2 text-amber-300">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Highest volume · {windowLabel}</p>
              <Link href={adminAppPath(`users/${top.user_id}`)} className="mt-1 block text-2xl font-bold hover:text-amber-300">
                {top.name}
              </Link>
              <p className="mt-1 text-sm text-muted-foreground">
                {top.send_count} moves · peer {formatNaira(top.peer_naira)} · bank {formatNaira(top.bank_naira)} · total{' '}
                {formatNaira(top.total_naira)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Today {formatNaira(top.today_naira)}</p>
            </div>
          </div>
        </Card>
      ) : null}

      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full text-sm">
          <thead className="bg-card text-left text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Moves</th>
              <th className="px-4 py-3">Today</th>
              <th className="px-4 py-3">Peer</th>
              <th className="px-4 py-3">Bank</th>
              <th className="px-4 py-3">Total volume</th>
              <th className="px-4 py-3">Last move</th>
            </tr>
          </thead>
          <tbody>
            {(data?.senders ?? []).map((row, index) => (
              <tr key={row.user_id} className="border-t border-white/5">
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{index + 1}</td>
                <td className="px-4 py-3">
                  <Link href={adminAppPath(`users/${row.user_id}`)} className="font-medium hover:text-amber-300">
                    {row.name}
                  </Link>
                  <p className="font-mono text-xs text-muted-foreground">{row.phone || row.email || '—'}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold">{row.send_count}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.peer_count} peer · {row.bank_count} bank
                  </p>
                </td>
                <td className="px-4 py-3">{volumeCell(row.today_bu, row.today_naira)}</td>
                <td className="px-4 py-3">{volumeCell(row.peer_bu, row.peer_naira)}</td>
                <td className="px-4 py-3">{volumeCell(row.bank_bu, row.bank_naira)}</td>
                <td className="px-4 py-3">{volumeCell(row.total_bu, row.total_naira)}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{formatWhen(row.last_sent_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading ? <p className="px-4 py-8 text-sm text-muted-foreground">Loading send activity…</p> : null}
        {!loading && !error && !(data?.senders?.length) ? (
          <p className="px-4 py-8 text-sm text-muted-foreground">
            No peer or bank outbound moves in {days === 1 ? 'today' : `the last ${days} days`}.
          </p>
        ) : null}
      </div>

      {data ? (
        <p className="text-xs text-muted-foreground">
          Ranked by total volume, then move count. Matched {data.matched.toLocaleString()} outbound moves from{' '}
          {data.scanned.toLocaleString()} scanned ledger rows in this window.
        </p>
      ) : null}
    </div>
  )
}
