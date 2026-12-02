'use client'

import { useEffect, useState } from 'react'
import { DecoyShell } from '@/components/decoy/shell'
import { getDecoyMonitoring } from '@/lib/decoy/fake-data'
import { reportDecoyEvent } from '@/components/decoy/telemetry-client'

export default function DecoyMonitoringPage() {
  const [data, setData] = useState(() => getDecoyMonitoring())

  useEffect(() => {
    reportDecoyEvent({ eventType: 'dashboard_view', path: '/admin/monitoring' })
    const id = window.setInterval(() => setData(getDecoyMonitoring()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <DecoyShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold text-white">System Monitoring</h2>
          <p className="mt-1 text-sm text-slate-400">Infrastructure health, regional latency, and capacity.</p>
        </div>

        <div className="grid gap-3 lg:grid-cols-3">
          {data.regions.map((region) => (
            <div key={region.name} className="rounded-xl border border-cyan-400/15 bg-black/35 p-4">
              <p className="text-xs uppercase tracking-wide text-slate-400">{region.name}</p>
              <p className="mt-2 text-2xl font-semibold text-cyan-100">{region.latencyMs} ms</p>
              <p className="mt-1 text-xs text-emerald-300/90">Uptime {region.uptime}</p>
            </div>
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-white/10 bg-black/35">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/10 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Service</th>
                <th className="px-4 py-3 font-medium">CPU</th>
                <th className="px-4 py-3 font-medium">Memory</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.services.map((svc) => (
                <tr key={svc.name} className="border-b border-white/5 text-slate-200">
                  <td className="px-4 py-3">{svc.name}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded bg-white/10">
                        <div className="h-full bg-cyan-400" style={{ width: `${svc.cpu}%` }} />
                      </div>
                      <span className="text-xs text-slate-400">{svc.cpu}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-20 overflow-hidden rounded bg-white/10">
                        <div className="h-full bg-blue-400" style={{ width: `${svc.mem}%` }} />
                      </div>
                      <span className="text-xs text-slate-400">{svc.mem}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={svc.status === 'healthy' ? 'text-emerald-300' : 'text-amber-300'}>
                      {svc.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DecoyShell>
  )
}
