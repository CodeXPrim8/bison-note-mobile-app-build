'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'
import { adminAppPath } from '@/lib/admin/path'
import { formatEventDateTime } from '@/lib/datetime'

type ReferredRow = {
  referral_id: string
  id: string
  name: string
  phone: string | null
  email: string | null
  naira: number
  bu: number
  funded_bu: number
  spent_bu: number
  volume_bu: number
  status: string
  reward_bu: number
  joined_at: string | null
  qualified: boolean
}

type ReferralsPayload = {
  user: { id: string; name: string; phone: string | null; email: string | null; naira: number; bu: number }
  code: string | null
  reward_bu: number
  qualify_bu: number
  earned_bu: number
  referred_count: number
  referrer: {
    id: string
    name: string
    phone: string | null
    email: string | null
    code: string | null
    naira: number
    bu: number
  } | null
  referred: ReferredRow[]
}

export default function AdminUserReferralsPage() {
  const params = useParams<{ userId: string }>()
  const [data, setData] = useState<ReferralsPayload | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    adminFetch<ReferralsPayload>(`/api/admin/users/${params.userId}/referrals`)
      .then(setData)
      .catch((err: Error) => setError(err.message))
  }, [params.userId])

  if (error && !data) return <p className="text-destructive">{error}</p>
  if (!data) return <p className="text-muted-foreground">Loading referrals…</p>

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={adminAppPath(`users/${params.userId}`)}
          className="inline-flex items-center gap-1 text-sm text-amber-200/80 hover:text-amber-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {data.user.name}
        </Link>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-300">
          Referral network
        </p>
        <h1 className="mt-1 text-3xl font-bold">People {data.user.name} referred</h1>
        <p className="text-sm text-muted-foreground">
          {data.referred_count} friend{data.referred_count === 1 ? '' : 's'} · earned{' '}
          {data.earned_bu.toLocaleString()} ɃU
          {data.code ? ` · code ${data.code}` : ''}
        </p>
      </div>

      {data.referrer ? (
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Referred by</p>
          <Link
            href={adminAppPath(`users/${data.referrer.id}`)}
            className="mt-2 block text-lg font-semibold text-amber-100 hover:underline"
          >
            {data.referrer.name}
          </Link>
          <p className="text-sm text-muted-foreground">
            {data.referrer.phone || 'no phone'}
            {data.referrer.code ? ` · used ${data.referrer.code}` : ''}
            {' · '}
            balance {formatNaira(data.referrer.naira)}
          </p>
        </Card>
      ) : null}

      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-muted-foreground">
              <th className="px-4 py-3 font-medium">Friend</th>
              <th className="px-4 py-3 font-medium">Balance</th>
              <th className="px-4 py-3 font-medium">Funded</th>
              <th className="px-4 py-3 font-medium">Spent</th>
              <th className="px-4 py-3 font-medium">Volume</th>
              <th className="px-4 py-3 font-medium">Reward</th>
              <th className="px-4 py-3 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody>
            {data.referred.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                  No referrals yet.
                </td>
              </tr>
            ) : (
              data.referred.map((row) => (
                <tr key={row.referral_id} className="border-b border-white/5 hover:bg-white/[0.03]">
                  <td className="px-4 py-3">
                    <Link
                      href={adminAppPath(`users/${row.id}`)}
                      className="font-semibold text-amber-100 hover:underline"
                    >
                      {row.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {row.phone || 'no phone'}
                      {row.email ? ` · ${row.email}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 tabular-nums">
                    <p>{formatNaira(row.naira)}</p>
                    <p className="text-xs text-muted-foreground">{row.bu.toLocaleString()} ɃU</p>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{row.funded_bu.toLocaleString()} ɃU</td>
                  <td className="px-4 py-3 tabular-nums">{row.spent_bu.toLocaleString()} ɃU</td>
                  <td className="px-4 py-3 tabular-nums">
                    {row.volume_bu.toLocaleString()} ɃU
                    <p className="text-[11px] text-muted-foreground">
                      {row.qualified ? 'Qualified' : `Need ${data.qualify_bu.toLocaleString()} ɃU`}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        row.status === 'paid'
                          ? 'rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300'
                          : 'rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200'
                      }
                    >
                      {row.status === 'paid' ? `Paid ${row.reward_bu}` : 'Pending'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {row.joined_at ? formatEventDateTime(row.joined_at) : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
