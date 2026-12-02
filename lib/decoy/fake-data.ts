/** Synthetic ops metrics — decorative only; never tied to live platform balances. */

function seeded(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function dayLabels(count: number) {
  const out: string[] = []
  const now = new Date()
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    out.push(d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }))
  }
  return out
}

export function getDecoyOverview() {
  const rand = seeded(Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')) + 42)
  const days = dayLabels(14)
  const traffic = days.map(() => Math.round(40 + rand() * 180))
  const authFails = days.map(() => Math.round(2 + rand() * 28))
  const latency = days.map(() => Math.round(80 + rand() * 140))

  return {
    generatedAt: new Date().toISOString(),
    kpis: [
      { label: 'Active sessions', value: String(128 + Math.floor(rand() * 40)), hint: 'Rolling 15m', tone: 'cyan' as const },
      { label: 'API health', value: '99.97%', hint: 'Edge + core', tone: 'blue' as const },
      { label: 'Auth challenges', value: String(14 + Math.floor(rand() * 20)), hint: 'Last hour', tone: 'amber' as const },
      { label: 'Blocked probes', value: String(6 + Math.floor(rand() * 12)), hint: 'WAF + rate', tone: 'red' as const },
    ],
    series: { days, traffic, authFails, latency },
    nodes: [
      { id: 'edge', label: 'Edge GW', status: 'online' as const },
      { id: 'auth', label: 'Auth', status: 'online' as const },
      { id: 'ledger', label: 'Ledger', status: 'online' as const },
      { id: 'risk', label: 'Risk Engine', status: 'degraded' as const },
      { id: 'notify', label: 'Notify', status: 'online' as const },
      { id: 'vault', label: 'Secrets Vault', status: 'online' as const },
    ],
    timeline: [
      { t: '2m ago', level: 'info', text: 'Heartbeat OK — region af-south-1' },
      { t: '11m ago', level: 'warn', text: 'Elevated login latency on auth-west' },
      { t: '34m ago', level: 'info', text: 'Certificate rotation completed' },
      { t: '1h ago', level: 'alert', text: 'Rate-limit tripwire fired on /admin' },
      { t: '3h ago', level: 'info', text: 'Settlement reconciliation job finished' },
    ],
  }
}

export function getDecoyMonitoring() {
  const rand = seeded(991)
  return {
    services: [
      { name: 'Payments core', cpu: 32 + Math.floor(rand() * 20), mem: 48 + Math.floor(rand() * 15), status: 'healthy' },
      { name: 'Wallet API', cpu: 28 + Math.floor(rand() * 25), mem: 51 + Math.floor(rand() * 12), status: 'healthy' },
      { name: 'KYC pipeline', cpu: 18 + Math.floor(rand() * 15), mem: 40 + Math.floor(rand() * 10), status: 'healthy' },
      { name: 'Fraud scoring', cpu: 55 + Math.floor(rand() * 20), mem: 62 + Math.floor(rand() * 18), status: 'watch' },
      { name: 'SMS gateway', cpu: 12 + Math.floor(rand() * 10), mem: 33 + Math.floor(rand() * 8), status: 'healthy' },
      { name: 'Analytics bus', cpu: 22 + Math.floor(rand() * 18), mem: 44 + Math.floor(rand() * 14), status: 'healthy' },
    ],
    regions: [
      { name: 'Lagos edge', latencyMs: 18 + Math.floor(rand() * 12), uptime: '99.99%' },
      { name: 'London edge', latencyMs: 92 + Math.floor(rand() * 20), uptime: '99.98%' },
      { name: 'Frankfurt core', latencyMs: 110 + Math.floor(rand() * 25), uptime: '99.97%' },
    ],
  }
}

export function getDecoyAccess() {
  return {
    roles: [
      { name: 'Platform Admin', seats: 4, lastChange: '12d ago' },
      { name: 'Treasury Ops', seats: 6, lastChange: '3d ago' },
      { name: 'Support L2', seats: 11, lastChange: '1d ago' },
      { name: 'Read-only Audit', seats: 3, lastChange: '28d ago' },
    ],
    recent: [
      { user: 'ops.treasury', action: 'Viewed settlement batch', when: '8m ago', ip: '102.89.••.••' },
      { user: 'support.l2', action: 'Opened case #48219', when: '22m ago', ip: '41.190.••.••' },
      { user: 'audit.readonly', action: 'Exported compliance pack', when: '1h ago', ip: '105.112.••.••' },
      { user: 'platform.admin', action: 'Rotated API key (masked)', when: '5h ago', ip: '154.66.••.••' },
    ],
  }
}

export function getDecoySecurityActivity() {
  return {
    events: [
      { id: 'SEC-9182', severity: 'high', title: 'Repeated /admin auth failures', source: 'WAF', when: '14m ago' },
      { id: 'SEC-9177', severity: 'medium', title: 'Unusual User-Agent on console', source: 'Edge', when: '41m ago' },
      { id: 'SEC-9164', severity: 'low', title: 'Geo mismatch on MFA challenge', source: 'Auth', when: '2h ago' },
      { id: 'SEC-9151', severity: 'info', title: 'Policy pack v3.4 published', source: 'SOC', when: '6h ago' },
      { id: 'SEC-9138', severity: 'medium', title: 'Scanner fingerprint on /admin', source: 'Honeypot', when: '9h ago' },
    ],
  }
}
