'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ShieldCheck, Fingerprint, LockKeyhole } from 'lucide-react'
import { decoyAppPath } from '@/lib/decoy/path'
import {
  ensureDecoySessionId,
  readDecoySession,
  writeDecoySession,
} from '@/components/decoy/session'
import { reportDecoyEvent } from '@/components/decoy/telemetry-client'
import { DecoyNetworkCanvas } from '@/components/decoy/network-canvas'

export default function DecoyLoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pulse, setPulse] = useState(true)

  useEffect(() => {
    if (readDecoySession()) {
      router.replace(decoyAppPath('overview'))
      return
    }
    reportDecoyEvent({ eventType: 'page_view', path: '/admin', meta: { surface: 'login' } })
    const id = window.setInterval(() => setPulse((v) => !v), 1400)
    return () => window.clearInterval(id)
  }, [router])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const sessionId = ensureDecoySessionId()
      const res = await fetch('/api/decoy/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, sessionId }),
      })
      const data = await res.json()
      if (!res.ok || !data.status) {
        setError(data.message || 'Authentication failed')
        setLoading(false)
        return
      }
      writeDecoySession(data.session)
      router.replace(decoyAppPath('overview'))
    } catch {
      setError('Secure channel unavailable. Retry shortly.')
      setLoading(false)
    }
  }

  return (
    <div className="bu-decoy relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(47,123,255,0.22),transparent_42%),radial-gradient(circle_at_85%_10%,rgba(34,224,255,0.14),transparent_36%),linear-gradient(165deg,#04060c,#070b16_45%,#050812)]" />
        <div className="absolute inset-0 opacity-60">
          <DecoyNetworkCanvas />
        </div>
      </div>

      <div className="relative z-10 w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="text-[11px] uppercase tracking-[0.35em] text-cyan-300/80">Ƀucks · Secure Access</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">Admin Portal</h1>
          <p className="mt-2 text-sm text-slate-300/80">Authorized operators only. All access is monitored.</p>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-cyan-400/20 bg-black/45 p-6 shadow-[0_0_60px_rgba(34,224,255,0.08)] backdrop-blur-xl"
        >
          <div className="mb-5 flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full bg-emerald-400 ${pulse ? 'opacity-100' : 'opacity-40'}`} />
              SOC online
            </span>
            <span className="inline-flex items-center gap-1 text-cyan-200/80">
              <Fingerprint className="h-3.5 w-3.5" /> MFA required
            </span>
          </div>

          <label className="block text-xs font-medium uppercase tracking-wide text-slate-400">
            Admin email
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0a1020] px-3 py-2.5 text-sm text-white outline-none ring-cyan-400/40 placeholder:text-slate-500 focus:ring-2"
              placeholder="admin@getbucks.com.ng"
            />
          </label>

          <label className="mt-4 block text-xs font-medium uppercase tracking-wide text-slate-400">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#0a1020] px-3 py-2.5 text-sm text-white outline-none ring-cyan-400/40 placeholder:text-slate-500 focus:ring-2"
              placeholder="••••••••••••"
            />
          </label>

          {error ? <p className="mt-3 text-sm text-rose-300">{error}</p> : null}

          <button
            type="submit"
            disabled={loading}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#2f7bff] to-[#1bb8d6] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(47,123,255,0.35)] transition hover:brightness-110 disabled:opacity-60"
          >
            <LockKeyhole className="h-4 w-4" />
            {loading ? 'Verifying credentials…' : 'Sign in securely'}
          </button>

          <div className="mt-5 flex items-start gap-2 rounded-lg border border-white/5 bg-white/5 p-3 text-[11px] leading-relaxed text-slate-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
            This console is protected by continuous threat intelligence. Unauthorized access attempts are logged and escalated.
          </div>
        </form>
      </div>
    </div>
  )
}
