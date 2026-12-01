'use client'

import { useCallback, useEffect, useState } from 'react'
import { LIVE_GIFT_TIERS, giftById, type LiveGiftEvent } from '@/lib/live-gifts/catalog'
import {
  clearPreviewLastEvent,
  publishPreviewGift,
  subscribePreviewLive,
} from '@/lib/live-gifts/preview-bus'
import { GiftSpectacle } from '@/components/live-gifts/gift-spectacle'

/** Transparent stage for LIVE Studio Link source (preview). */
export function OverlayStage() {
  const [playing, setPlaying] = useState<LiveGiftEvent | null>(null)
  const [queue, setQueue] = useState<LiveGiftEvent[]>([])

  useEffect(() => {
    return subscribePreviewLive((state) => {
      if (!state.lastEvent) return
      setQueue((q) => {
        if (q.some((e) => e.id === state.lastEvent!.id) || playing?.id === state.lastEvent!.id) return q
        return [...q, state.lastEvent!]
      })
      clearPreviewLastEvent()
    })
  }, [playing?.id])

  useEffect(() => {
    if (playing || queue.length === 0) return
    const [next, ...rest] = queue
    setPlaying(next)
    setQueue(rest)
  }, [playing, queue])

  const onDone = useCallback(() => setPlaying(null), [])

  return (
    <div className="relative mx-auto min-h-[720px] w-full max-w-md overflow-hidden rounded-[28px] bg-transparent">
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(45deg, #1a2338 25%, transparent 25%), linear-gradient(-45deg, #1a2338 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1a2338 75%), linear-gradient(-45deg, transparent 75%, #1a2338 75%)',
          backgroundSize: '24px 24px',
          backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0',
        }}
      />
      <div className="absolute left-4 top-4 z-20 rounded-full border border-white/20 bg-black/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/70 backdrop-blur">
        Overlay preview · transparent stage
      </div>

      <GiftSpectacle event={playing} onDone={onDone} />

      {!playing ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="rounded-full bg-black/35 px-4 py-2 text-xs text-white/55 backdrop-blur">
            Waiting for gifts…
          </p>
        </div>
      ) : null}

      <div className="absolute bottom-4 left-4 right-4 z-20 flex flex-wrap gap-2">
        {LIVE_GIFT_TIERS.map((tier) => (
          <button
            key={tier.id}
            type="button"
            onClick={() =>
              publishPreviewGift({
                id: `overlay-${Date.now()}`,
                giftId: tier.id,
                tiktokUsername: '@overlay_test',
                amountNaira: giftById(tier.id).amountNaira,
                createdAt: Date.now(),
                payMethod: 'test',
              })
            }
            className="rounded-full border border-white/25 bg-black/45 px-2.5 py-1 text-[10px] font-semibold text-white/80 backdrop-blur"
          >
            {tier.name}
          </button>
        ))}
      </div>
    </div>
  )
}
