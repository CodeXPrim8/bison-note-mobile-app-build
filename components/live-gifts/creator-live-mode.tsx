'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  LIVE_GIFT_TIERS,
  formatNaira,
  giftById,
  type LiveGiftEvent,
  type LiveGiftId,
} from '@/lib/live-gifts/catalog'
import {
  clearPreviewLastEvent,
  getPreviewLiveState,
  publishPreviewGift,
  resetPreviewLiveState,
  subscribePreviewLive,
  type PreviewLiveState,
} from '@/lib/live-gifts/preview-bus'
import { GiftSpectacle } from '@/components/live-gifts/gift-spectacle'

export function CreatorLiveMode() {
  const [state, setState] = useState<PreviewLiveState>(() =>
    typeof window === 'undefined'
      ? {
          sessionTotal: 41_100,
          goalCurrent: 384_000,
          goalTarget: 500_000,
          recent: [],
          lastEvent: null,
        }
      : getPreviewLiveState(),
  )
  const [playing, setPlaying] = useState<LiveGiftEvent | null>(null)
  const [queue, setQueue] = useState<LiveGiftEvent[]>([])

  useEffect(() => subscribePreviewLive(setState), [])

  useEffect(() => {
    if (!state.lastEvent) return
    setQueue((q) => {
      if (q.some((e) => e.id === state.lastEvent!.id) || playing?.id === state.lastEvent!.id) return q
      return [...q, state.lastEvent!]
    })
    clearPreviewLastEvent()
  }, [state.lastEvent, playing?.id])

  useEffect(() => {
    if (playing || queue.length === 0) return
    const [next, ...rest] = queue
    setPlaying(next)
    setQueue(rest)
  }, [playing, queue])

  const onSpectacleDone = useCallback(() => setPlaying(null), [])

  function fireTest(giftId: LiveGiftId) {
    const gift = giftById(giftId)
    publishPreviewGift({
      id: `test-${Date.now()}`,
      giftId,
      tiktokUsername: '@preview_fan',
      amountNaira: gift.amountNaira,
      createdAt: Date.now(),
      payMethod: 'test',
    })
  }

  const progress = Math.min(100, Math.round((state.goalCurrent / state.goalTarget) * 100))

  return (
    <div className="relative mx-auto flex min-h-[720px] w-full max-w-md flex-col overflow-hidden rounded-[28px] border border-white/10 bg-[#07101f] text-white shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(34,224,255,0.08),_transparent_60%)]" />

      <div className="relative flex items-center justify-between px-5 pt-5">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#ff2d95] opacity-60" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#ff2d95]" />
          </span>
          <p className="text-sm font-bold uppercase tracking-[0.16em]">Live Mode</p>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-lg font-bold tabular-nums">{formatNaira(state.sessionTotal)}</p>
          <button
            type="button"
            onClick={() => {
              resetPreviewLiveState()
              setPlaying(null)
              setQueue([])
            }}
            className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-white/70 hover:bg-white/5"
          >
            End Live
          </button>
        </div>
      </div>

      <div className="relative mx-5 mt-4">
        <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
          <span>Camera goal</span>
          <span className="text-[#22e0ff]">{progress}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2f7bff] to-[#22e0ff]"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-1.5 text-xs text-white/45">
          {formatNaira(state.goalCurrent)} raised · {formatNaira(state.goalTarget)} goal
        </p>
      </div>

      <div className="relative mx-5 mt-4 flex min-h-[280px] flex-1 items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-[#050b16]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(47,123,255,0.15),_transparent_55%)]" />
        {!playing ? (
          <div className="relative z-10 px-6 text-center text-white/40">
            <p className="text-3xl text-[#22e0ff]/70">✦</p>
            <p className="mt-2 text-sm font-medium">Gift spectacles appear here</p>
            <p className="mt-1 text-xs">Transparent stage for LIVE Studio Link / second phone</p>
          </div>
        ) : null}
        <GiftSpectacle event={playing} onDone={onSpectacleDone} />
      </div>

      <div className="relative px-5 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">Test a gift</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {LIVE_GIFT_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              onClick={() => fireTest(tier.id)}
              className="rounded-full border px-3 py-1.5 text-xs font-semibold transition hover:brightness-110"
              style={{ borderColor: `${tier.accent}66`, color: tier.accent, background: `${tier.accent}14` }}
            >
              {tier.name} {formatNaira(tier.amountNaira)}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-4 px-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">Recent gifts</p>
        <ul className="mt-2 space-y-2">
          {state.recent.slice(0, 5).map((item) => {
            const g = giftById(item.giftId)
            return (
              <li
                key={item.id}
                className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-sm"
              >
                <span>
                  <span className="font-semibold text-white">{item.tiktokUsername}</span>
                  <span className="text-white/45"> sent {g.name}</span>
                </span>
                <span className="tabular-nums text-white/70">{formatNaira(item.amountNaira)}</span>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="relative m-5 space-y-3 rounded-2xl border border-[#2f7bff]/35 bg-[#2f7bff]/10 p-3 text-xs leading-relaxed text-white/75">
        <p>
          <span className="font-semibold text-[#22e0ff]">Phone tip:</span> Keep this open on a second phone while
          TikTok is on Device camera.
        </p>
        <p>
          <span className="font-semibold text-[#22e0ff]">Pro:</span> TikTok LIVE Studio → Add source → Link → paste
          Overlay URL.
        </p>
        <div className="border-t border-white/10 pt-2 text-[11px] text-white/55">
          <p className="font-semibold uppercase tracking-[0.12em] text-white/40">How creators show gifts</p>
          <p className="mt-1">Device camera · companion phone + shoutout</p>
          <p>LIVE Studio · Link overlay · best for visible animations</p>
          <p>Mobile gaming · screen share of Live Mode · advanced only</p>
        </div>
      </div>
    </div>
  )
}
