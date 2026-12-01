'use client'

import { useEffect, useState } from 'react'
import { giftById, formatNaira, type LiveGiftEvent, type LiveGiftId } from '@/lib/live-gifts/catalog'

type Props = {
  event: LiveGiftEvent | null
  compact?: boolean
  onDone?: () => void
  durationMs?: number
}

export function GiftSpectacle({ event, compact, onDone, durationMs = 3200 }: Props) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!event) {
      setVisible(false)
      return
    }
    setVisible(true)
    const t = window.setTimeout(() => {
      setVisible(false)
      onDone?.()
    }, durationMs)
    return () => window.clearTimeout(t)
    // Intentionally key off event.id so parent inline onDone does not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, durationMs])

  if (!event || !visible) return null

  const gift = giftById(event.giftId)

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center overflow-hidden ${
        compact ? 'p-4' : 'p-6'
      }`}
      aria-live="polite"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-[#07101f]/20 via-transparent to-[#07101f]/50" />
      <SpectacleVisual giftId={event.giftId} accent={gift.accent} />
      <div className="relative mt-6 text-center">
        <p
          className="text-lg font-bold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)] sm:text-xl"
          style={{ textShadow: `0 0 24px ${gift.accent}` }}
        >
          {event.tiktokUsername}
        </p>
        <p className="mt-1 text-sm font-semibold text-white/90">
          sent {gift.name} · {formatNaira(event.amountNaira)}
        </p>
      </div>
      <style>{`
        @keyframes bu-gift-rise {
          0% { opacity: 0; transform: translateY(40px) scale(0.7); }
          18% { opacity: 1; transform: translateY(0) scale(1.05); }
          70% { opacity: 1; transform: translateY(-8px) scale(1); }
          100% { opacity: 0; transform: translateY(-28px) scale(0.95); }
        }
        @keyframes bu-spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes bu-pulse-ring {
          0% { transform: scale(0.6); opacity: 0.8; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        @keyframes bu-float-petal {
          0% { transform: translateY(30px) rotate(0deg); opacity: 0; }
          20% { opacity: 1; }
          100% { transform: translateY(-80px) rotate(40deg); opacity: 0; }
        }
        @keyframes bu-spark {
          0% { transform: scale(0); opacity: 0; }
          40% { transform: scale(1); opacity: 1; }
          100% { transform: scale(0.4); opacity: 0; }
        }
      `}</style>
    </div>
  )
}

function SpectacleVisual({ giftId, accent }: { giftId: LiveGiftId; accent: string }) {
  return (
    <div
      className="relative flex h-44 w-44 items-center justify-center sm:h-52 sm:w-52"
      style={{ animation: 'bu-gift-rise 3.1s ease-out forwards' }}
    >
      <span
        className="absolute h-full w-full rounded-full"
        style={{
          border: `2px solid ${accent}`,
          animation: 'bu-pulse-ring 1.4s ease-out infinite',
          opacity: 0.5,
        }}
      />
      <span
        className="absolute h-[78%] w-[78%] rounded-full"
        style={{
          border: `1px solid ${accent}88`,
          animation: 'bu-pulse-ring 1.4s ease-out 0.35s infinite',
        }}
      />

      {giftId === 'spark' && <SparkBurst accent={accent} />}
      {giftId === 'rose' && <RoseBurst accent={accent} />}
      {giftId === 'fire' && <FireBurst accent={accent} />}
      {giftId === 'crown' && <CrownBurst accent={accent} />}
      {giftId === 'legend' && <LegendBurst accent={accent} />}
    </div>
  )
}

function SparkBurst({ accent }: { accent: string }) {
  return (
    <>
      {Array.from({ length: 12 }).map((_, i) => (
        <span
          key={i}
          className="absolute text-lg font-bold"
          style={{
            color: accent,
            left: '50%',
            top: '50%',
            animation: `bu-spark 1.2s ease-out ${(i % 5) * 0.08}s infinite`,
            transform: `rotate(${i * 30}deg) translateY(-54px)`,
          }}
        >
          ✦
        </span>
      ))}
      <span className="relative text-5xl" style={{ color: accent, textShadow: `0 0 28px ${accent}` }}>
        ✦
      </span>
    </>
  )
}

function RoseBurst({ accent }: { accent: string }) {
  return (
    <>
      {Array.from({ length: 8 }).map((_, i) => (
        <span
          key={i}
          className="absolute text-2xl"
          style={{
            color: accent,
            left: `${20 + (i % 4) * 18}%`,
            bottom: '18%',
            animation: `bu-float-petal 2.4s ease-out ${i * 0.12}s infinite`,
          }}
        >
          ❀
        </span>
      ))}
      <span className="relative text-5xl" style={{ color: accent, textShadow: `0 0 28px ${accent}` }}>
        ❀
      </span>
    </>
  )
}

function FireBurst({ accent }: { accent: string }) {
  return (
    <div className="relative flex h-28 w-28 items-end justify-center">
      <div
        className="absolute bottom-2 h-24 w-16 rounded-[40%] blur-[1px]"
        style={{
          background: `linear-gradient(180deg, #ffe08a 0%, ${accent} 45%, #ff2d95 100%)`,
          boxShadow: `0 0 40px ${accent}`,
          animation: 'bu-spin-slow 3s linear infinite',
          borderRadius: '50% 50% 40% 40%',
        }}
      />
      <span className="relative z-10 mb-2 text-4xl text-white drop-shadow-lg">✧</span>
    </div>
  )
}

function CrownBurst({ accent }: { accent: string }) {
  return (
    <div className="relative">
      <div
        className="absolute -inset-6 rounded-full opacity-40 blur-2xl"
        style={{ background: accent }}
      />
      <div
        className="relative flex h-24 w-28 flex-col items-center justify-end rounded-b-2xl border-2 pb-2"
        style={{
          borderColor: accent,
          background: `linear-gradient(180deg, #142a56 0%, #07101f 100%)`,
          boxShadow: `0 0 32px ${accent}88`,
        }}
      >
        <div className="absolute -top-5 flex w-full justify-around px-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="h-4 w-3 rounded-t-full"
              style={{
                background: accent,
                height: i === 2 ? 22 : 14,
                boxShadow: `0 0 10px ${accent}`,
              }}
            />
          ))}
        </div>
        <span className="text-2xl" style={{ color: accent }}>
          ♛
        </span>
      </div>
    </div>
  )
}

function LegendBurst({ accent }: { accent: string }) {
  return (
    <div className="relative flex h-36 w-36 items-center justify-center">
      <div
        className="absolute inset-0 rounded-full opacity-50 blur-xl"
        style={{
          background: `conic-gradient(from 90deg, #22e0ff, #2f7bff, ${accent}, #ff2d95, #22e0ff)`,
          animation: 'bu-spin-slow 4s linear infinite',
        }}
      />
      <div className="relative z-10 flex h-24 w-24 flex-col items-center justify-center rounded-2xl border border-white/20 bg-[#07101f]/80 backdrop-blur">
        <span className="text-4xl" style={{ color: accent, textShadow: `0 0 20px ${accent}` }}>
          ★
        </span>
        <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/80">Legend</span>
      </div>
      {Array.from({ length: 10 }).map((_, i) => (
        <span
          key={i}
          className="absolute text-xs text-white"
          style={{
            left: '50%',
            top: '50%',
            animation: `bu-spark 1.6s ease-out ${i * 0.1}s infinite`,
            transform: `rotate(${i * 36}deg) translateY(-70px)`,
            color: i % 2 ? '#22e0ff' : accent,
          }}
        >
          ★
        </span>
      ))}
    </div>
  )
}
