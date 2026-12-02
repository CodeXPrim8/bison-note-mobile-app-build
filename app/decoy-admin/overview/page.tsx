'use client'

import { useEffect, useState } from 'react'
import { DecoyShell } from '@/components/decoy/shell'
import { getDecoyOverview } from '@/lib/decoy/fake-data'
import { AreaChart } from '@/components/web/area-chart'
import { reportDecoyEvent } from '@/components/decoy/telemetry-client'

export default function DecoyOverviewPage() {
  const [data, setData] = useState(() => getDecoyOverview())

  useEffect(() => {
    reportDecoyEvent({ eventType: 'dashboard_view', path: '/admin/overview' })
    const id = window.setInterval(() => setData(getDecoyOverview()), 20_000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <DecoyShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold text-white">Operations Overview</h2>
          <p className="mt-1 text-sm text-slate-400">Live posture across payments, auth, and edge controls.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {data.kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-cyan-400/15 bg-black/35 p-4 backdrop-blur"
            >
              <p className="text-xs uppercase tracking-wide text-slate-400">{kpi.label}</p>
              <p className="mt-2 text-2xl font-semibold text-cyan-100">{kpi.value}</p>
              <p className="mt-1 text-xs text-slate-500">{kpi.hint}</p>
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <div className="rounded-xl border border-white/10 bg-black/35 p-4 lg:col-span-3">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-medium text-white">Console traffic · 14d</h3>
              <span className="text-[11px] text-cyan-300/80">synthetic mirror</span>
            </div>
            <AreaChart points={data.series.traffic} accent="#22e0ff" secondary={data.series.authFails} secondaryAccent="#f59e0b" />
          </div>

          <div className="rounded-xl border border-white/10 bg-black/35 p-4 lg:col-span-2">
            <h3 className="mb-3 text-sm font-medium text-white">Service mesh</h3>
            <ul className="space-y-2">
              {data.nodes.map((node) => (
                <li
                  key={node.id}
                  className="flex items-center justify-between rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-sm"
                >
                  <span className="text-slate-200">{node.label}</span>
                  <span
                    className={
                      node.status === 'online'
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }
                  >
                    {node.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-black/35 p-4">
          <h3 className="mb-3 text-sm font-medium text-white">Security event timeline</h3>
          <ol className="space-y-3">
            {data.timeline.map((item) => (
              <li key={`${item.t}-${item.text}`} className="flex gap-3 text-sm">
                <span className="w-16 shrink-0 text-xs text-slate-500">{item.t}</span>
                <span
                  className={
                    item.level === 'alert'
                      ? 'text-rose-300'
                      : item.level === 'warn'
                        ? 'text-amber-300'
                        : 'text-slate-300'
                  }
                >
                  {item.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </DecoyShell>
  )
}
