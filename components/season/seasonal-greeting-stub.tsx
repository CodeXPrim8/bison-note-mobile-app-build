'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  resolveSeasonalGreeting,
  seasonalSlogan,
  type SeasonalGreeting,
} from '@/lib/seasonal-greeting'

export function SeasonalGreetingStub({
  greeting: greetingProp,
  className = '',
  freeze = false,
}: {
  greeting?: SeasonalGreeting
  className?: string
  /** Freeze slogan rotation while capturing PDF. */
  freeze?: boolean
}) {
  const greeting = useMemo(() => greetingProp ?? resolveSeasonalGreeting(), [greetingProp])
  const [sloganOffset, setSloganOffset] = useState(0)
  const [fade, setFade] = useState(true)

  useEffect(() => {
    if (freeze) return
    const id = window.setInterval(() => {
      setFade(false)
      window.setTimeout(() => {
        setSloganOffset((n) => n + 1)
        setFade(true)
      }, 280)
    }, 3200)
    return () => window.clearInterval(id)
  }, [freeze])

  const slogan = seasonalSlogan(greeting, new Date(), sloganOffset)

  return (
    <div className={`relative rounded-xl ${className}`.trim()}>
      <div
        className="relative overflow-hidden rounded-xl"
        style={{
          background: `linear-gradient(145deg, ${greeting.panelFrom}, ${greeting.panelTo})`,
          boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${greeting.accent} 35%, transparent)`,
        }}
      >
        <img
          src={greeting.art}
          alt={greeting.artAlt}
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(115deg, rgba(7,16,31,0.84) 10%, rgba(7,16,31,0.48) 55%, rgba(7,16,31,0.22) 100%)',
          }}
        />

        <div className="relative z-[1] flex flex-col gap-2 px-3 py-2.5">
          <div>
            <p
              className="text-[9px] font-semibold uppercase tracking-[0.2em]"
              style={{ color: greeting.accentSoft }}
            >
              {greeting.eyebrow}
            </p>
            <p className="mt-0.5 text-[15px] font-semibold leading-tight tracking-tight text-white">
              {greeting.headline}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-white/70">{greeting.greeting}</p>
          </div>

          <div
            className="rounded-lg px-2.5 py-1.5"
            style={{
              background: 'rgba(255,255,255,0.94)',
              boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.7)',
            }}
          >
            <p
              className="text-[9px] font-semibold uppercase tracking-[0.16em]"
              style={{ color: greeting.accent }}
            >
              Ƀucks
            </p>
            <p
              className="mt-0.5 text-[12px] font-semibold leading-snug text-[#0b1733] transition-opacity duration-300"
              style={{ opacity: fade ? 1 : 0 }}
            >
              {slogan}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
