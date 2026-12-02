'use client'

import { useEffect, useState } from 'react'
import { DecoyShell } from '@/components/decoy/shell'
import { getDecoySecurityActivity } from '@/lib/decoy/fake-data'
import { reportDecoyEvent } from '@/components/decoy/telemetry-client'

function severityClass(level: string) {
  if (level === 'high') return 'text-rose-300 bg-rose-400/10 border-rose-400/20'
  if (level === 'medium') return 'text-amber-300 bg-amber-400/10 border-amber-400/20'
  if (level === 'low') return 'text-sky-300 bg-sky-400/10 border-sky-400/20'
  return 'text-slate-300 bg-white/5 border-white/10'
}

export default function DecoySecurityPage() {
  const [data] = useState(() => getDecoySecurityActivity())

  useEffect(() => {
    reportDecoyEvent({ eventType: 'dashboard_view', path: '/admin/security' })
  }, [])

  return (
    <DecoyShell>
      <div className="space-y-6">
        <div>
          <h2 className="text-2xl font-semibold text-white">Security Activity</h2>
          <p className="mt-1 text-sm text-slate-400">Tripwires, WAF hits, and console anomalies.</p>
        </div>

        <div className="space-y-3">
          {data.events.map((event) => (
            <button
              key={event.id}
              type="button"
              onClick={() =>
                reportDecoyEvent({
                  eventType: 'action_click',
                  path: '/admin/security',
                  meta: { action: 'open_security_event', id: event.id },
                })
              }
              className="flex w-full flex-col gap-2 rounded-xl border border-white/10 bg-black/35 p-4 text-left transition hover:border-cyan-400/25 hover:bg-black/45 md:flex-row md:items-center md:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-slate-500">{event.id}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[11px] uppercase ${severityClass(event.severity)}`}>
                    {event.severity}
                  </span>
                </div>
                <p className="mt-2 text-sm text-white">{event.title}</p>
                <p className="mt-1 text-xs text-slate-500">Source · {event.source}</p>
              </div>
              <p className="text-xs text-slate-400">{event.when}</p>
            </button>
          ))}
        </div>
      </div>
    </DecoyShell>
  )
}
