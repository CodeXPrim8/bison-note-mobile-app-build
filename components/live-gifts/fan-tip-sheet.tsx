'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  LIVE_GIFT_TIERS,
  formatNaira,
  giftById,
  normalizeTiktokUsername,
  type LiveGiftId,
} from '@/lib/live-gifts/catalog'
import { publishPreviewGift } from '@/lib/live-gifts/preview-bus'
import { GiftSpectacle } from '@/components/live-gifts/gift-spectacle'

const REMEMBER_KEY = 'bu_live_gift_tiktok_username'

type Props = {
  creatorName?: string
  creatorHandle?: string
  goalCurrent?: number
  goalTarget?: number
}

export function FanTipSheet({
  creatorName = 'Amara Moon',
  creatorHandle = '@amaramoon',
  goalCurrent = 384_000,
  goalTarget = 500_000,
}: Props) {
  const [giftId, setGiftId] = useState<LiveGiftId>('fire')
  const [username, setUsername] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [successEvent, setSuccessEvent] = useState<import('@/lib/live-gifts/catalog').LiveGiftEvent | null>(null)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_KEY)
      if (saved) setUsername(saved)
    } catch {
      /* ignore */
    }
  }, [])

  const gift = useMemo(() => giftById(giftId), [giftId])
  const progress = Math.min(100, Math.round((goalCurrent / goalTarget) * 100))
  const left = Math.max(0, goalTarget - goalCurrent)

  async function send(method: 'bucks' | 'naira') {
    const at = normalizeTiktokUsername(username)
    if (!at) {
      setNote('Add your TikTok @username for the shoutout.')
      return
    }
    setBusy(true)
    setNote(null)
    if (remember) {
      try {
        window.localStorage.setItem(REMEMBER_KEY, at)
      } catch {
        /* ignore */
      }
    }
    // Preview only — fake short “payment”
    await new Promise((r) => setTimeout(r, method === 'bucks' ? 450 : 700))
    const event = {
      id: `tip-${Date.now()}`,
      giftId,
      tiktokUsername: at,
      amountNaira: gift.amountNaira,
      createdAt: Date.now(),
      payMethod: method,
    }
    const state = publishPreviewGift(event)
    setSuccessEvent(state.lastEvent)
    setBusy(false)
    setNote(
      method === 'bucks'
        ? 'Preview: gift sent with Ƀucks (mock). Open Creator Live Mode to see the pop.'
        : 'Preview: gift sent with Naira (mock). Open Creator Live Mode to see the pop.',
    )
  }

  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-[#07101f] text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(47,123,255,0.18),_transparent_55%)]" />

      <div className="relative px-5 pb-6 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#2f7bff] to-[#22e0ff] text-sm font-bold text-[#07101f]">
              AM
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-base font-semibold tracking-tight">{creatorName}</p>
                <span className="text-[#22e0ff]" aria-hidden>
                  ✓
                </span>
              </div>
              <p className="text-sm text-white/55">{creatorHandle}</p>
            </div>
          </div>
          <span className="rounded-full bg-[#ff2d95]/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#ff2d95]">
            ● Live
          </span>
        </div>

        <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
            <span>New camera goal</span>
            <span className="text-[#22e0ff]">{progress}%</span>
          </div>
          <p className="mt-2 text-lg font-bold tracking-tight">
            {formatNaira(goalCurrent)} <span className="text-white/40">/</span> {formatNaira(goalTarget)}
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#22e0ff]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-white/50">
            {formatNaira(left)} left to go · Thank you for being here.
          </p>
        </div>

        <div className="mt-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">Choose a gift</p>
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-white/55">NGN ₦</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {LIVE_GIFT_TIERS.map((tier) => {
              const selected = tier.id === giftId
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setGiftId(tier.id)}
                  className="rounded-2xl border px-1 py-2.5 text-center transition"
                  style={{
                    borderColor: selected ? tier.accent : 'rgba(255,255,255,0.1)',
                    background: selected ? `${tier.accent}22` : 'rgba(255,255,255,0.03)',
                    boxShadow: selected ? `0 0 20px ${tier.accent}33` : undefined,
                  }}
                >
                  <span className="block text-lg" style={{ color: tier.accent }}>
                    {tier.emoji}
                  </span>
                  <span className="mt-1 block text-[10px] font-semibold text-white/90">{tier.name}</span>
                  <span className="block text-[9px] text-white/45">{formatNaira(tier.amountNaira)}</span>
                </button>
              )
            })}
          </div>
        </div>

        <label className="mt-5 block">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
            TikTok @username for shoutout
          </span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="@yourusername"
            className="mt-2 w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none ring-[#22e0ff]/0 placeholder:text-white/30 focus:border-[#22e0ff]/40 focus:ring-2 focus:ring-[#22e0ff]/20"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label className="mt-3 flex items-center gap-2 text-sm text-white/70">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 rounded border-white/20 bg-transparent accent-[#2f7bff]"
          />
          Remember me next time
        </label>

        <button
          type="button"
          disabled={busy}
          onClick={() => void send('bucks')}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#2f7bff] to-[#22e0ff] px-4 py-3.5 text-sm font-bold text-[#07101f] transition hover:brightness-110 disabled:opacity-60"
        >
          {busy ? 'Sending…' : `Pay with Ƀucks · ${formatNaira(gift.amountNaira)}`}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void send('naira')}
          className="mt-2 w-full rounded-2xl border border-white/15 bg-white/[0.03] px-4 py-3 text-sm font-semibold text-white/85 transition hover:bg-white/[0.06] disabled:opacity-60"
        >
          Pay with Naira ₦
        </button>

        {note ? <p className="mt-3 text-center text-xs text-[#22e0ff]/90">{note}</p> : null}
        <p className="mt-4 text-center text-[11px] text-white/35">♢ Preview only · no real money moves</p>
      </div>

      {successEvent ? (
        <div className="absolute inset-0 z-50 bg-[#07101f]/75 backdrop-blur-[2px]">
          <GiftSpectacle event={successEvent} onDone={() => setSuccessEvent(null)} />
        </div>
      ) : null}
    </div>
  )
}
