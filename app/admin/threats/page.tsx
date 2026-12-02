'use client'

import { useCallback, useEffect, useState } from 'react'
import { ShieldAlert, Radar, Activity, Eye } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { adminFetch } from '@/components/admin/api'

type Incident = {
  id: string
  title: string
  summary: string
  severity: string
  status: string
  primary_ip: string | null
  risk_score: number
  event_count: number
  first_seen_at: string
  last_seen_at: string
  tags: string[] | null
  notes: string | null
}

type EventRow = {
  id: string
  session_id: string | null
  event_type: string
  severity: string
  path: string | null
  method: string | null
  ip_raw: string | null
  user_agent: string | null
  username_attempt: string | null
  password_len: number | null
  risk_score: number
  tags: string[] | null
  created_at: string
}

type Payload = {
  summary: {
    open_incidents: number
    high_or_critical: number
    events_recent: number
    avg_risk: number
  }
  incidents: Incident[]
  events: EventRow[]
}

function severityTone(level: string) {
  if (level === 'critical' || level === 'high') return 'text-rose-300'
  if (level === 'medium') return 'text-amber-300'
  if (level === 'low') return 'text-sky-300'
  return 'text-muted-foreground'
}

export default function ThreatIntelPage() {
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('open')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(() => {
    adminFetch<Payload>(`/api/admin/threats?status=${encodeURIComponent(statusFilter)}&limit=50`)
      .then(setData)
      .catch((err: Error) => setError(err.message))
  }, [statusFilter])

  useEffect(() => {
    load()
    const id = window.setInterval(load, 30_000)
    return () => window.clearInterval(id)
  }, [load])

  async function updateIncident(id: string, status: Incident['status']) {
    setBusyId(id)
    try {
      await adminFetch('/api/admin/threats', {
        method: 'PATCH',
        body: JSON.stringify({ id, status }),
      })
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  if (error && !data) {
    return (
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">Threat Intel</h1>
        <p className="text-muted-foreground">{error}</p>
        <p className="text-sm text-muted-foreground">
          If tables are missing, run migration <code>0042_decoy_threat_intel.sql</code> in Supabase.
        </p>
      </div>
    )
  }

  if (!data) return <p className="text-muted-foreground">Loading threat intelligence…</p>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Threat Intel</h1>
          <p className="mt-1 text-muted-foreground">
            Decoy <code>/admin</code> honeypot hits — isolated from live Super Admin controls.
          </p>
        </div>
        <div className="flex gap-2">
          {['open', 'watching', 'closed', 'all'].map((s) => (
            <Button
              key={s}
              size="sm"
              variant={statusFilter === s ? 'default' : 'secondary'}
              onClick={() => setStatusFilter(s)}
            >
              {s}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Open incidents</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-semibold">
            <ShieldAlert className="h-5 w-5 text-rose-400" />
            {data.summary.open_incidents}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">High / critical</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-semibold">
            <Radar className="h-5 w-5 text-amber-400" />
            {data.summary.high_or_critical}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Recent events</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-semibold">
            <Activity className="h-5 w-5 text-sky-400" />
            {data.summary.events_recent}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Avg risk (sample)</p>
          <p className="mt-2 flex items-center gap-2 text-2xl font-semibold">
            <Eye className="h-5 w-5 text-emerald-400" />
            {data.summary.avg_risk}
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="mb-3 text-lg font-semibold">Incidents</h2>
        {data.incidents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No incidents for this filter yet.</p>
        ) : (
          <ul className="space-y-3">
            {data.incidents.map((incident) => (
              <li key={incident.id} className="rounded-lg border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{incident.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{incident.summary}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      IP {incident.primary_ip || '—'} · risk {incident.risk_score} · events{' '}
                      {incident.event_count} · last {new Date(incident.last_seen_at).toLocaleString()}
                    </p>
                    {incident.tags?.length ? (
                      <p className="mt-1 text-xs text-muted-foreground">{incident.tags.join(' · ')}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className={`text-xs uppercase ${severityTone(incident.severity)}`}>
                      {incident.severity} · {incident.status}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === incident.id}
                        onClick={() => updateIncident(incident.id, 'watching')}
                      >
                        Watch
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === incident.id}
                        onClick={() => updateIncident(incident.id, 'closed')}
                      >
                        Close
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === incident.id}
                        onClick={() => updateIncident(incident.id, 'false_positive')}
                      >
                        False positive
                      </Button>
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="mb-3 text-lg font-semibold">Recent decoy events</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">When</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">IP</th>
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Risk</th>
                <th className="py-2">UA</th>
              </tr>
            </thead>
            <tbody>
              {data.events.map((event) => (
                <tr key={event.id} className="border-t border-border align-top">
                  <td className="py-2 pr-3 whitespace-nowrap text-xs text-muted-foreground">
                    {new Date(event.created_at).toLocaleString()}
                  </td>
                  <td className="py-2 pr-3">
                    <span className={severityTone(event.severity)}>{event.event_type}</span>
                    <div className="text-xs text-muted-foreground">{event.path}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono text-xs">{event.ip_raw || '—'}</td>
                  <td className="py-2 pr-3">
                    {event.username_attempt || '—'}
                    {event.password_len != null ? (
                      <div className="text-xs text-muted-foreground">pwd len {event.password_len}</div>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">{event.risk_score}</td>
                  <td className="py-2 max-w-[240px] truncate text-xs text-muted-foreground" title={event.user_agent || ''}>
                    {event.user_agent || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
