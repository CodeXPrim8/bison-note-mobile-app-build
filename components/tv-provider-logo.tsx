'use client'

import type { ReactNode } from 'react'
import type { TvProviderId } from '@/lib/vtu/tv'
import { cn } from '@/lib/utils'

function DstvMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#0033A0" />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fill="#fff"
        fontSize="11"
        fontWeight="800"
        fontFamily="Arial Black, Arial, sans-serif"
        letterSpacing="-0.4"
      >
        DStv
      </text>
    </svg>
  )
}

function GotvMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#E30613" />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fill="#fff"
        fontSize="11"
        fontWeight="800"
        fontFamily="Arial Black, Arial, sans-serif"
        letterSpacing="-0.4"
      >
        GOtv
      </text>
    </svg>
  )
}

function StartimesMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#F36C00" />
      <path d="M24 9l2.4 7.4H34l-6 4.4 2.3 7.2L24 23.6l-6.3 4.4 2.3-7.2-6-4.4h7.6L24 9z" fill="#fff" />
    </svg>
  )
}

function ShowmaxMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#E4002B" />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fill="#fff"
        fontSize="9"
        fontWeight="800"
        fontFamily="Arial Black, Arial, sans-serif"
        letterSpacing="-0.3"
      >
        SHOW
      </text>
    </svg>
  )
}

const MARKS: Record<TvProviderId, (props: { className?: string }) => ReactNode> = {
  dstv: DstvMark,
  gotv: GotvMark,
  startimes: StartimesMark,
  showmax: ShowmaxMark,
}

const COLORS: Record<TvProviderId, string> = {
  dstv: '#0033A0',
  gotv: '#E30613',
  startimes: '#F36C00',
  showmax: '#E4002B',
}

export function TvProviderLogo({
  providerId,
  className = 'h-9 w-9',
}: {
  providerId?: TvProviderId | string | null
  className?: string
}) {
  const id = String(providerId || '').toLowerCase() as TvProviderId
  const Mark = MARKS[id]

  if (!Mark) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-xl bg-neutral-200 text-[10px] font-bold text-neutral-500',
          className,
        )}
        aria-hidden
      >
        TV
      </span>
    )
  }

  return (
    <span
      className={cn(
        'shrink-0 overflow-hidden rounded-xl shadow-[0_6px_14px_rgba(11,23,51,0.12)] ring-1 ring-black/5',
        className,
      )}
      style={{ backgroundColor: COLORS[id] }}
    >
      <Mark className="h-full w-full" />
    </span>
  )
}
