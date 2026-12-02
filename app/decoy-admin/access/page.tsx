'use client'

import { useEffect, useState } from 'react'
import { DecoyShell } from '@/components/decoy/shell'
import { getDecoyAccess } from '@/lib/decoy/fake-data'
import { reportDecoyEvent } from '@/components/decoy/telemetry-client'

export default function DecoyAccessPage() {
  const [data] = useState(() => getDecoyAccess())
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    reportDecoyEvent({ eventType: 'dashboard_view', path: '/admin/access' })
  }, [])

  function pretendAction(label: string) {
    reportDecoyEvent({ eventType: 'action_click', path: '/admin/access', meta: { action: label } })
    setToast('Change queued for dual-control approval.')
    window.setTimeout(() => setToast(null), 2600)
  }

  return (
    <DecoyShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-white">Access Management</h2>
            <p className="mt-1 text-sm text-slate-400">Roles, seats, and privileged operator activity.</p>
          </div>
          <button
            type="button"
            onClick={() => pretendAction('invite_operator')}
            className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2 text-sm text-cyan-100 hover:bg-cyan-400/20"
          >
            Invite operator
          </button>
        </div>

        {toast ? (
          <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">
            {toast}
          </p>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {data.roles.map((role) => (
            <div key={role.name} className="rounded-xl border border-white/10 bg-black/35 p-4">
              <p className="text-sm font-medium text-white">{role.name}</p>
              <p className="mt-2 text-2xl text-cyan-100">{role.seats}</p>
              <p className="mt-1 text-xs text-slate-500">Last change {role.lastChange}</p>
              <button
                type="button"
                onClick={() => pretendAction(`edit_role:${role.name}`)}
                className="mt-3 text-xs text-cyan-300 hover:text-cyan-200"
              >
                Edit policy
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-white/10 bg-black/35 p-4">
          <h3 className="mb-3 text-sm font-medium text-white">Recent privileged actions</h3>
          <ul className="space-y-2">
            {data.recent.map((row) => (
              <li
                key={`${row.user}-${row.when}`}
                className="grid gap-1 rounded-lg border border-white/5 bg-white/[0.03] px-3 py-2 text-sm md:grid-cols-[1.2fr_2fr_0.8fr_1fr]"
              >
                <span className="text-cyan-100">{row.user}</span>
                <span className="text-slate-300">{row.action}</span>
                <span className="text-slate-500">{row.when}</span>
                <span className="font-mono text-xs text-slate-400">{row.ip}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </DecoyShell>
  )
}
