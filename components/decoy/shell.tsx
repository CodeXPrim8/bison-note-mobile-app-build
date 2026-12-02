'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  Activity,
  LayoutDashboard,
  Lock,
  Radar,
  Shield,
  LogOut,
  Menu,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { decoyAppPath } from '@/lib/decoy/path'
import { clearDecoySession, readDecoySession, type DecoySession } from '@/components/decoy/session'
import { reportDecoyEvent } from '@/components/decoy/telemetry-client'
import { DecoyNetworkCanvas } from '@/components/decoy/network-canvas'

const LINKS = [
  { href: decoyAppPath('overview'), label: 'Overview', icon: LayoutDashboard },
  { href: decoyAppPath('monitoring'), label: 'System Monitoring', icon: Radar },
  { href: decoyAppPath('access'), label: 'Access Management', icon: Lock },
  { href: decoyAppPath('security'), label: 'Security Activity', icon: Shield },
]

export function DecoyShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [session, setSession] = useState<DecoySession | null>(null)
  const [open, setOpen] = useState(false)
  const [live, setLive] = useState(true)

  useEffect(() => {
    const s = readDecoySession()
    if (!s) {
      router.replace(decoyAppPath())
      return
    }
    setSession(s)
    reportDecoyEvent({ eventType: 'dashboard_view', path: pathname })
  }, [pathname, router])

  useEffect(() => {
    const id = window.setInterval(() => setLive((v) => !v), 1600)
    return () => window.clearInterval(id)
  }, [])

  function signOut() {
    reportDecoyEvent({ eventType: 'action_click', meta: { action: 'sign_out' } })
    clearDecoySession()
    router.replace(decoyAppPath())
  }

  if (!session) {
    return (
      <div className="bu-decoy flex min-h-screen items-center justify-center text-sm text-cyan-200/70">
        Establishing secure channel…
      </div>
    )
  }

  return (
    <div className="bu-decoy min-h-screen">
      <div className="pointer-events-none fixed inset-0 opacity-40">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(47,123,255,0.18),transparent_40%),radial-gradient(circle_at_80%_0%,rgba(34,224,255,0.12),transparent_35%),linear-gradient(180deg,#05070f,#070b16_50%,#04060c)]" />
        <div className="absolute inset-x-0 top-0 h-64 opacity-70">
          <DecoyNetworkCanvas />
        </div>
      </div>

      <div className="relative z-10 flex min-h-screen flex-col md:flex-row">
        <aside className="hidden w-64 shrink-0 border-r border-cyan-400/10 bg-black/40 p-4 backdrop-blur-md md:block">
          <div className="mb-8">
            <p className="text-[11px] uppercase tracking-[0.28em] text-cyan-300/70">Ƀucks Control</p>
            <h1 className="mt-1 text-xl font-semibold text-white">Admin Portal</h1>
            <p className="mt-2 flex items-center gap-2 text-xs text-emerald-300/90">
              <span className={cn('inline-block h-2 w-2 rounded-full bg-emerald-400', live && 'animate-pulse')} />
              Live monitoring
            </p>
          </div>
          <nav className="space-y-1">
            {LINKS.map((item) => {
              const Icon = item.icon
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => reportDecoyEvent({ eventType: 'nav_click', meta: { href: item.href } })}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition',
                    active
                      ? 'bg-cyan-400/15 text-cyan-100 ring-1 ring-cyan-400/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              )
            })}
          </nav>
          <div className="mt-10 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-slate-300">
            <p className="font-medium text-cyan-100">{session.displayName}</p>
            <p className="mt-1 text-slate-400">{session.role}</p>
            <button
              type="button"
              onClick={signOut}
              className="mt-3 inline-flex items-center gap-1.5 text-rose-300 hover:text-rose-200"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-cyan-400/10 bg-[#070b16]/85 px-4 py-3 backdrop-blur md:px-6">
            <div className="flex items-center gap-3 md:hidden">
              <button
                type="button"
                className="rounded-lg border border-white/10 p-2 text-cyan-100"
                onClick={() => setOpen((v) => !v)}
                aria-label="Menu"
              >
                {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <div>
                <p className="text-sm font-semibold text-white">Ƀucks Admin</p>
                <p className="text-[11px] text-cyan-200/70">Secure operations</p>
              </div>
            </div>
            <div className="hidden items-center gap-2 text-xs text-slate-300 md:flex">
              <Activity className="h-3.5 w-3.5 text-cyan-300" />
              SOC channel encrypted · region af-south-1
            </div>
            <div className="flex items-center gap-2 text-xs text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
              Systems nominal
            </div>
          </header>

          {open ? (
            <div className="border-b border-white/10 bg-black/70 p-3 md:hidden">
              {LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    setOpen(false)
                    reportDecoyEvent({ eventType: 'nav_click', meta: { href: item.href } })
                  }}
                  className="block rounded-lg px-3 py-2.5 text-sm text-slate-200 hover:bg-white/5"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}

          <main className="p-4 md:p-8">{children}</main>
        </div>
      </div>
    </div>
  )
}
