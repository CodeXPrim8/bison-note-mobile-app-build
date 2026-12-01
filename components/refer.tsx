'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { Check, Copy, Link2, Users } from 'lucide-react'
import { formatBu } from '@/lib/bu-rate'
import { formatEventDateTime } from '@/lib/datetime'
import { REFERRAL_QUALIFY_BU, REFERRAL_REWARD_BU, normalizeReferralCode } from '@/lib/referrals-shared'

type ReferralStats = {
  code: string
  link_path: string
  reward_bu: number
  earned_bu: number
  referral_count: number
  already_referred: boolean
  referrals: Array<{
    id: string
    reward_bu: number
    status: string
    created_at: string
    friend_label?: string
  }>
}

function readPendingInviteCode() {
  if (typeof window === 'undefined') return ''
  const params = new URLSearchParams(window.location.search)
  const fromQuery = normalizeReferralCode(String(params.get('ref') || ''))
  if (fromQuery) return fromQuery
  return normalizeReferralCode(String(window.sessionStorage.getItem('bu_referral_code') || ''))
}

function clearPendingInviteCode() {
  try {
    window.sessionStorage.removeItem('bu_referral_code')
  } catch {
    // ignore
  }
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (url.searchParams.has('ref')) {
    url.searchParams.delete('ref')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
  }
}

export default function Refer() {
  const [stats, setStats] = useState<ReferralStats | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [messageOk, setMessageOk] = useState(false)
  const [copied, setCopied] = useState<'code' | 'link' | null>(null)
  const [claimCode, setClaimCode] = useState('')
  const [claimBusy, setClaimBusy] = useState(false)
  const [autoClaimed, setAutoClaimed] = useState(false)

  const shareLink = useMemo(() => {
    if (!stats?.code) return ''
    if (typeof window === 'undefined') return stats.link_path
    return `${window.location.origin}/r/${stats.code}`
  }, [stats?.code, stats?.link_path])

  const loadStats = useCallback(async () => {
    const res = await fetch('/api/referrals', { credentials: 'include', cache: 'no-store' })
    const json = await res.json()
    if (!json.status) {
      setMessageOk(false)
      setMessage(json.message || 'Could not load referrals')
      return null
    }
    const next = json.data as ReferralStats
    setStats(next)
    return next
  }, [])

  const claimInvite = useCallback(
    async (raw: string, opts?: { silent?: boolean }) => {
      const code = normalizeReferralCode(raw)
      if (!code) return false
      setClaimBusy(true)
      if (!opts?.silent) {
        setMessage(null)
        setMessageOk(false)
      }
      try {
        const res = await fetch('/api/referrals', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        })
        const json = await res.json()
        if (!json.status) {
          // Already linked is fine for deep-link open.
          if (json.code === 'REFERRAL_USED' || /already/i.test(String(json.message || ''))) {
            clearPendingInviteCode()
            await loadStats()
            if (!opts?.silent) {
              setMessageOk(true)
              setMessage('This account already has a referral linked.')
            }
            return true
          }
          if (!opts?.silent) {
            setMessageOk(false)
            setMessage(json.message || 'Could not apply that code')
          }
          return false
        }
        clearPendingInviteCode()
        setClaimCode('')
        if (json.data) setStats(json.data as ReferralStats)
        else await loadStats()
        setMessageOk(true)
        setMessage(json.message || 'Invite linked.')
        return true
      } catch {
        if (!opts?.silent) {
          setMessageOk(false)
          setMessage('Could not apply that code')
        }
        return false
      } finally {
        setClaimBusy(false)
      }
    },
    [loadStats],
  )

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const next = await loadStats()
        if (cancelled || !next) return
        const pending = readPendingInviteCode()
        if (!pending || next.already_referred || autoClaimed) return
        if (normalizeReferralCode(pending) === normalizeReferralCode(next.code)) {
          clearPendingInviteCode()
          return
        }
        setAutoClaimed(true)
        setClaimCode(pending)
        await claimInvite(pending, { silent: true })
      } catch {
        if (!cancelled) {
          setMessageOk(false)
          setMessage('Could not load referrals')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [autoClaimed, claimInvite, loadStats])

  useEffect(() => {
    const refresh = () => {
      void loadStats().catch(() => undefined)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(refresh, 20000)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [loadStats])

  async function copy(kind: 'code' | 'link') {
    const value = kind === 'code' ? stats?.code : shareLink
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopied(kind)
      window.setTimeout(() => setCopied(null), 1600)
    } catch {
      setCopied(null)
    }
  }

  const brandGradient = 'linear-gradient(135deg, #2f7bff 0%, #8b5cf6 52%, #ff2d95 100%)'
  const copyBtnStyle = {
    background: brandGradient,
    boxShadow: '0 10px 22px rgba(47,123,255,0.28)',
  } as const

  return (
    <div className="space-y-4 bg-transparent px-4 pb-28 pt-4 text-neutral-950">
      <div
        className="relative overflow-hidden rounded-[30px] p-5 text-white"
        style={{
          background: brandGradient,
          boxShadow:
            '0 20px 44px rgba(47,123,255,0.32), inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 0 rgba(0,0,0,0.08)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(255,255,255,0.75), transparent)',
          }}
        />
        <div
          className="pointer-events-none absolute -right-10 -top-8 h-36 w-36 rounded-full opacity-40 blur-2xl"
          style={{ background: 'radial-gradient(circle, rgba(34,224,255,0.55), transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute -bottom-10 -left-8 h-32 w-32 rounded-full opacity-35 blur-2xl"
          style={{ background: 'radial-gradient(circle, rgba(255,45,149,0.45), transparent 70%)' }}
        />
        <div className="relative mx-auto mb-3 aspect-[4/3] w-full max-w-[180px] overflow-hidden rounded-[18px] bg-white p-1.5 shadow-[0_12px_28px_rgba(11,23,51,0.2)]">
          <div className="relative h-full w-full">
            <Image
              src="/refer-campaign.png"
              alt=""
              fill
              className="object-contain object-center"
              sizes="180px"
              priority
            />
          </div>
        </div>
        <div className="relative text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/70">Invite & earn</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Refer friends</h1>
          <p className="mt-1 text-sm text-white/80">
            Earn Ƀ{formatBu(REFERRAL_REWARD_BU)} after a friend joins and funds or spends Ƀ
            {formatBu(REFERRAL_QUALIFY_BU)}.
          </p>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-2">
          <div
            className="rounded-2xl px-3 py-3"
            style={{
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.28)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25)',
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-white/65">Earned</p>
            <p className="mt-1 text-xl font-bold tabular-nums">Ƀ {formatBu(stats?.earned_bu ?? 0)}</p>
          </div>
          <div
            className="rounded-2xl px-3 py-3"
            style={{
              background: 'rgba(255,255,255,0.16)',
              border: '1px solid rgba(255,255,255,0.28)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25)',
            }}
          >
            <p className="text-[10px] uppercase tracking-wide text-white/65">Friends joined</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{stats?.referral_count ?? 0}</p>
          </div>
        </div>
      </div>

      <div className="bu-glass space-y-3 rounded-[26px] p-4">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#8b5cf6]" />
          <h2 className="text-sm font-semibold">Your invite tools</h2>
        </div>
        <div
          className="rounded-2xl px-3 py-3"
          style={{
            background: 'linear-gradient(165deg, rgba(255,255,255,0.95), rgba(239,244,255,0.9))',
            border: '1px solid rgba(47,123,255,0.18)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,1)',
          }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2f7bff]">Code</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate font-mono text-base font-bold tracking-wide">
              {stats?.code || '…'}
            </p>
            <button
              type="button"
              onClick={() => void copy('code')}
              className="bu-press inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
              style={copyBtnStyle}
            >
              {copied === 'code' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied === 'code' ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <div
          className="rounded-2xl px-3 py-3"
          style={{
            background: 'linear-gradient(165deg, rgba(255,255,255,0.95), rgba(239,244,255,0.9))',
            border: '1px solid rgba(47,123,255,0.18)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,1)',
          }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#2f7bff]">Link</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm text-neutral-700">{shareLink || '…'}</p>
            <button
              type="button"
              onClick={() => void copy('link')}
              className="bu-press inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-white"
              style={copyBtnStyle}
            >
              {copied === 'link' ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              {copied === 'link' ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      </div>

      {stats && !stats.already_referred ? (
        <div className="bu-glass space-y-3 rounded-[26px] p-4">
          <h2 className="text-sm font-semibold">Have a friend’s code?</h2>
          <p className="text-xs text-muted-foreground">
            Enter it once. After you fund or spend Ƀ{formatBu(REFERRAL_QUALIFY_BU)}, they earn Ƀ
            {formatBu(REFERRAL_REWARD_BU)}.
          </p>
          <div className="flex gap-2">
            <input
              value={claimCode}
              onChange={(e) => setClaimCode(normalizeReferralCode(e.target.value))}
              placeholder="e.g. BU18B36036"
              className="bu-glass-soft min-w-0 flex-1 rounded-2xl px-3 py-2.5 font-mono text-sm uppercase outline-none"
              maxLength={12}
              autoCapitalize="characters"
            />
            <button
              type="button"
              disabled={claimBusy || claimCode.length < 4}
              onClick={() => void claimInvite(claimCode)}
              className="bu-press rounded-2xl px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              style={copyBtnStyle}
            >
              {claimBusy ? '…' : 'Apply'}
            </button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p className={`text-sm ${messageOk ? 'text-emerald-700' : 'text-destructive'}`}>{message}</p>
      ) : null}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Recent referrals</h3>
        {!stats?.referrals?.length ? (
          <div className="bu-glass-soft rounded-2xl px-4 py-6 text-center text-sm text-muted-foreground">
            No referrals yet. Share your code to start earning.
          </div>
        ) : (
          stats.referrals.map((row) => {
            const paid = row.status === 'paid'
            return (
              <div key={row.id} className="bu-glass-soft flex items-center justify-between rounded-2xl px-3 py-2.5">
                <div>
                  <p className="text-sm font-semibold">{row.friend_label || 'Friend'}</p>
                  <p className="text-xs text-muted-foreground">
                    {paid
                      ? `+Ƀ ${formatBu(row.reward_bu)} · ${
                          row.created_at ? formatEventDateTime(row.created_at) : 'Paid'
                        }`
                      : `Joined · waiting for Ƀ${formatBu(REFERRAL_QUALIFY_BU)} fund/spend`}
                  </p>
                </div>
                <span
                  className={
                    paid
                      ? 'rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700'
                      : 'rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-700'
                  }
                >
                  {paid ? 'Paid' : 'Pending'}
                </span>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
