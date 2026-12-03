'use client'

import type { ReactNode } from 'react'
import type { VtuNetworkId } from '@/lib/vtu/networks'
import { VTU_NETWORKS } from '@/lib/vtu/networks'
import { cn } from '@/lib/utils'

function MtnMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#FFCC00" />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fill="#1A1A1A"
        fontSize="13"
        fontWeight="800"
        fontFamily="Arial Black, Arial, sans-serif"
        letterSpacing="-0.5"
      >
        MTN
      </text>
    </svg>
  )
}

function AirtelMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#ED1C24" />
      <path
        d="M24 10c6.2 0 10.8 3.4 12.4 8.6-2.2-1.4-4.8-2.2-7.6-2.2-7.2 0-12.6 5-12.6 12.2 0 2.2.5 4.2 1.4 6C14.2 31.4 12 26.8 12 21.4 12 14.4 17.2 10 24 10Z"
        fill="#fff"
      />
      <circle cx="29.5" cy="29.5" r="7.2" fill="#fff" />
      <circle cx="29.5" cy="29.5" r="3.2" fill="#ED1C24" />
    </svg>
  )
}

function GloMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#00A651" />
      <text
        x="24"
        y="30"
        textAnchor="middle"
        fill="#fff"
        fontSize="16"
        fontWeight="800"
        fontFamily="Arial Black, Arial, sans-serif"
        letterSpacing="-0.8"
      >
        glo
      </text>
    </svg>
  )
}

function NineMobileMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect width="48" height="48" rx="12" fill="#006F3C" />
      <text
        x="24"
        y="31"
        textAnchor="middle"
        fill="#fff"
        fontSize="22"
        fontWeight="800"
        fontFamily="Arial Black, Arial, sans-serif"
      >
        9
      </text>
    </svg>
  )
}

const MARKS: Record<VtuNetworkId, (props: { className?: string }) => ReactNode> = {
  mtn: MtnMark,
  airtel: AirtelMark,
  glo: GloMark,
  '9mobile': NineMobileMark,
}

export function NetworkLogo({
  networkId,
  className = 'h-9 w-9',
  showName = false,
}: {
  networkId?: VtuNetworkId | string | null
  className?: string
  showName?: boolean
}) {
  const id = String(networkId || '').toLowerCase() as VtuNetworkId
  const meta = VTU_NETWORKS[id]
  const Mark = MARKS[id]

  if (!meta || !Mark) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-xl bg-neutral-200 text-[10px] font-bold text-neutral-500',
          className,
        )}
        aria-hidden
      >
        ?
      </span>
    )
  }

  return (
    <span className={cn('inline-flex shrink-0 items-center gap-2', showName && 'min-w-0')}>
      <span className={cn('shrink-0 overflow-hidden rounded-xl shadow-[0_6px_14px_rgba(11,23,51,0.12)] ring-1 ring-black/5', className)}>
        <Mark className="h-full w-full" />
      </span>
      {showName ? (
        <span className="truncate text-sm font-bold" style={{ color: meta.color }}>
          {meta.name}
        </span>
      ) : null}
    </span>
  )
}
