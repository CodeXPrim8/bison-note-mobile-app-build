'use client'

import { useState } from 'react'
import { FanTipSheet } from '@/components/live-gifts/fan-tip-sheet'
import { CreatorLiveMode } from '@/components/live-gifts/creator-live-mode'
import { OverlayStage } from '@/components/live-gifts/overlay-stage'

type Tab = 'fan' | 'creator' | 'overlay'

const TABS: { id: Tab; label: string }[] = [
  { id: 'fan', label: 'Fan tip sheet' },
  { id: 'creator', label: 'Creator Live Mode' },
  { id: 'overlay', label: 'Overlay only' },
]

export default function LiveGiftsPreviewPage() {
  const [tab, setTab] = useState<Tab>('fan')

  return (
    <main className="min-h-screen bg-[#050810] px-4 py-6 text-white">
      <div className="mx-auto max-w-lg">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#22e0ff]/80">
          Preview · testing only
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Ƀucks Live Gifts</h1>
        <p className="mt-1 text-sm text-white/50">
          Mock pay · no wallet debit. Open Fan tip on one tab and Live Mode on another to test dual-phone sync.
        </p>

        <div className="mt-5 flex gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
          {TABS.map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 rounded-xl px-2 py-2.5 text-[11px] font-semibold transition sm:text-xs ${
                  active
                    ? 'bg-[#2f7bff] text-white shadow-[0_8px_24px_rgba(47,123,255,0.35)]'
                    : 'text-white/55 hover:text-white/80'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="mt-5">
          {tab === 'fan' ? <FanTipSheet /> : null}
          {tab === 'creator' ? <CreatorLiveMode /> : null}
          {tab === 'overlay' ? <OverlayStage /> : null}
        </div>
      </div>
    </main>
  )
}
