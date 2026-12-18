'use client'

import { useEffect, useState } from 'react'
import { Tv, X, Zap } from 'lucide-react'

const STORAGE_KEY = 'bu_bills_launch_popup_v1'

function AirtimeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Hand-crafted solid handset */}
      <path
        d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.24.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z"
        fill="currentColor"
      />
      {/* Crisp signal arcs */}
      <path
        d="M14.5 5.5a4 4 0 0 1 4 4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.9"
      />
      <path
        d="M14.5 2.5a7 7 0 0 1 7 7"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.6"
      />
    </svg>
  )
}

function DataIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* 4 ascending rounded cellular/data bars */}
      <rect x="3" y="15" width="3.2" height="6" rx="1.6" fill="currentColor" opacity="0.65" />
      <rect x="8" y="11.5" width="3.2" height="9.5" rx="1.6" fill="currentColor" opacity="0.8" />
      <rect x="13" y="7.5" width="3.2" height="13.5" rx="1.6" fill="currentColor" opacity="0.92" />
      <rect x="18" y="3.5" width="3.2" height="17.5" rx="1.6" fill="currentColor" />
    </svg>
  )
}

type BillsLaunchPopupProps = {
  onNavigate?: (page: string) => void
  /** When true, ignores localStorage and always renders open (used for preview). */
  forceOpen?: boolean
}

const SERVICES = [
  {
    label: 'Airtime',
    page: 'airtime',
    Icon: AirtimeIcon,
    iconBg: 'from-[#38bdf8] to-[#2563eb]',
    glow: 'shadow-[0_8px_18px_rgba(37,99,235,0.45)]',
  },
  {
    label: 'Data',
    page: 'data',
    Icon: DataIcon,
    iconBg: 'from-[#a855f7] to-[#6366f1]',
    glow: 'shadow-[0_8px_18px_rgba(124,58,237,0.45)]',
  },
  {
    label: 'Electricity',
    page: 'electricity',
    Icon: Zap,
    iconBg: 'from-[#22d3ee] to-[#0284c7]',
    glow: 'shadow-[0_8px_18px_rgba(6,182,212,0.45)]',
  },
  {
    label: 'TV',
    page: 'tv',
    Icon: Tv,
    iconBg: 'from-[#f472b6] to-[#9333ea]',
    glow: 'shadow-[0_8px_18px_rgba(192,38,211,0.45)]',
  },
] as const

const NETWORKS = [
  { name: 'MTN', cls: 'bg-[#facc15] text-[#0b1733]' },
  { name: 'Airtel', cls: 'bg-[#ef4444] text-white' },
  { name: 'glo', cls: 'bg-[#22c55e] text-white' },
  { name: 'T2', cls: 'bg-[#7c3aed] text-white' },
] as const

export function BillsLaunchPopup({ onNavigate, forceOpen = false }: BillsLaunchPopupProps) {
  const [open, setOpen] = useState(forceOpen)

  useEffect(() => {
    if (forceOpen) {
      setOpen(true)
      return
    }
    try {
      const seen = window.localStorage.getItem(STORAGE_KEY)
      if (!seen) {
        const t = window.setTimeout(() => setOpen(true), 450)
        return () => window.clearTimeout(t)
      }
    } catch {
      // ignore storage errors
    }
  }, [forceOpen])

  const dismiss = () => {
    setOpen(false)
    if (!forceOpen) {
      try {
        window.localStorage.setItem(STORAGE_KEY, '1')
      } catch {
        // ignore storage errors
      }
    }
  }

  const go = (page: string) => {
    dismiss()
    onNavigate?.(page)
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040a1a]/75 p-4 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bills-popup-title"
      onClick={dismiss}
    >
      <div
        className="relative w-full max-w-[380px] overflow-hidden rounded-[30px] bg-gradient-to-b from-[#0d1c44] via-[#091331] to-[#060c21] text-white shadow-[0_28px_70px_rgba(0,0,0,0.65),0_0_0_1px_rgba(56,189,248,0.28),inset_0_1px_0_rgba(255,255,255,0.2)] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ambient neon glows */}
        <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-[#38bdf8]/25 blur-3xl" />
        <div className="pointer-events-none absolute -right-14 top-12 h-48 w-48 rounded-full bg-[#a855f7]/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/2 h-44 w-64 -translate-x-1/2 rounded-full bg-[#2563eb]/30 blur-3xl" />

        {/* Close button */}
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80 ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/20 hover:text-white active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>

        {/* 3D Voucher Hero (2% Cashback) */}
        <div className="relative flex h-[190px] w-full items-center justify-center overflow-hidden bg-gradient-to-b from-[#7dd3fc] via-[#bae6fd] to-[#e0f2fe]">
          {/* Soft studio highlights */}
          <div className="pointer-events-none absolute -left-10 -top-10 h-40 w-40 rounded-full bg-white/50 blur-2xl" />
          <div className="pointer-events-none absolute -right-10 top-6 h-36 w-36 rounded-full bg-[#c084fc]/30 blur-2xl" />

          {/* Floating MTN bubble (top-left) */}
          <div className="pointer-events-none absolute left-5 top-5 z-20 flex h-9 w-9 -rotate-6 items-center justify-center rounded-full bg-gradient-to-br from-[#fde047] via-[#facc15] to-[#eab308] shadow-[0_6px_14px_rgba(234,179,8,0.45),inset_0_2px_4px_rgba(255,255,255,0.75)] ring-2 ring-white/85">
            <span className="rounded-full border border-[#0b1733]/80 px-1 py-[0.5px] text-[8px] font-black leading-none tracking-tight text-[#0b1733]">
              MTN
            </span>
          </div>

          {/* Floating Airtel bubble (mid-left) */}
          <div className="pointer-events-none absolute left-3 top-[74px] z-20 flex h-8 w-8 rotate-6 items-center justify-center rounded-full bg-gradient-to-br from-[#fb7185] via-[#ef4444] to-[#dc2626] shadow-[0_6px_14px_rgba(239,68,68,0.45),inset_0_2px_4px_rgba(255,255,255,0.65)] ring-2 ring-white/85">
            <span className="text-[8px] font-black lowercase leading-none tracking-tight text-white">
              airtel
            </span>
          </div>

          {/* Floating Glo bubble (bottom-left) */}
          <div className="pointer-events-none absolute bottom-12 left-7 z-20 flex h-7 w-7 -rotate-6 items-center justify-center rounded-full bg-gradient-to-br from-[#4ade80] via-[#22c55e] to-[#16a34a] shadow-[0_6px_14px_rgba(34,197,94,0.45),inset_0_2px_4px_rgba(255,255,255,0.65)] ring-2 ring-white/85">
            <span className="text-[9px] font-black lowercase leading-none text-white">
              glo
            </span>
          </div>

          {/* Floating T2 bubble (mid-right) */}
          <div className="pointer-events-none absolute right-4 top-[72px] z-20 flex h-8 w-8 rotate-6 items-center justify-center rounded-full bg-gradient-to-br from-[#a78bfa] via-[#7c3aed] to-[#6d28d9] shadow-[0_6px_14px_rgba(124,58,237,0.45),inset_0_2px_4px_rgba(255,255,255,0.65)] ring-2 ring-white/85">
            <span className="text-[10px] font-black leading-none tracking-tight text-white">
              T2
            </span>
          </div>

          {/* Floating green ON toggle top-right */}
          <div className="pointer-events-none absolute right-14 top-5 z-20 flex h-7 w-14 rotate-[6deg] items-center justify-end rounded-full bg-gradient-to-r from-[#86efac] to-[#4ade80] p-1 shadow-[0_8px_18px_rgba(34,197,94,0.4),inset_0_2px_3px_rgba(255,255,255,0.65)] ring-2 ring-white/90">
            <span className="h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.2)]" />
          </div>

          {/* Floating 4-point cyan/indigo sparkle bottom-left */}
          <svg
            viewBox="0 0 32 32"
            className="pointer-events-none absolute bottom-7 left-10 z-20 h-9 w-9 drop-shadow-[0_6px_12px_rgba(56,189,248,0.45)]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="popupStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#6ee7b7" />
                <stop offset="55%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
            </defs>
            <path
              d="M16 2 C17.5 11, 21 14.5, 30 16 C21 17.5, 17.5 21, 16 30 C14.5 21, 11 17.5, 2 16 C11 14.5, 14.5 11, 16 2 Z"
              fill="url(#popupStarGrad)"
            />
          </svg>

          {/* Floating warm flame/bolt badge bottom-right */}
          <div className="pointer-events-none absolute bottom-7 right-11 z-20 flex h-10 w-10 rotate-[10deg] items-center justify-center rounded-full bg-gradient-to-br from-[#fb7185] via-[#f97316] to-[#facc15] shadow-[0_8px_18px_rgba(249,115,22,0.45),inset_0_2px_4px_rgba(255,255,255,0.6)] ring-2 ring-white/85">
            <Zap className="h-5 w-5 fill-white text-white" />
          </div>

          {/* Center 3D Pink Voucher Ticket */}
          <div className="relative z-10 -mt-2 w-[210px] -rotate-[3deg] rounded-[22px] bg-gradient-to-br from-[#ff85bc] via-[#ff529c] to-[#db2777] px-5 py-3.5 text-white shadow-[0_8px_0_#9d174d,0_20px_32px_rgba(157,23,77,0.38),inset_0_2px_2px_rgba(255,255,255,0.55)] ring-1 ring-white/50">
            {/* Ticket notches */}
            <span className="pointer-events-none absolute -left-2.5 top-[64%] h-5 w-5 -translate-y-1/2 rounded-full bg-[#bae6fd]" />
            <span className="pointer-events-none absolute -right-2.5 top-[64%] h-5 w-5 -translate-y-1/2 rounded-full bg-[#bae6fd]" />

            {/* 2% + CASHBACK (matching 3D font, scaled down) */}
            <div className="flex items-center justify-center gap-1.5">
              <span className="text-[48px] font-black leading-none tracking-tight text-[#fff5f9] drop-shadow-[0_4px_0_rgba(157,23,77,0.55)]">
                2
              </span>
              <div className="flex flex-col items-start">
                <span className="text-[24px] font-black leading-none tracking-tight text-[#fff5f9] drop-shadow-[0_3px_0_rgba(157,23,77,0.5)]">
                  %
                </span>
                <span className="mt-0.5 whitespace-nowrap text-[13px] font-black uppercase leading-none tracking-tight text-[#fff5f9] drop-shadow-[0_2px_0_rgba(157,23,77,0.55)]">
                  CASHBACK
                </span>
              </div>
            </div>

            {/* Dashed tear line */}
            <div className="my-2.5 border-t-[1.5px] border-dashed border-white/50" />

            {/* Barcode + ɃUCKS mark */}
            <div className="flex items-center justify-between px-1">
              <div className="flex h-4 items-end gap-[2.5px] opacity-85" aria-hidden="true">
                <span className="h-full w-[2.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[1.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[3.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[1.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[2.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[1.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[3px] rounded-full bg-[#831843]" />
                <span className="h-full w-[1.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[2.5px] rounded-full bg-[#831843]" />
                <span className="h-full w-[2px] rounded-full bg-[#831843]" />
              </div>
              <span className="text-[10px] font-extrabold tracking-widest text-white/95">
                ɃUCKS
              </span>
            </div>
          </div>

          {/* Smooth bottom blend into dark card */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#091331] via-[#091331]/65 to-transparent" />
        </div>

        {/* Content Body */}
        <div className="relative z-10 -mt-3 px-5 pb-5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#38bdf8]/40 bg-[#0d1c44]/90 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#7dd3fc] backdrop-blur-sm">
            One Tap • All Sorted
          </span>

          <h2
            id="bills-popup-title"
            className="mt-2.5 text-[22px] font-extrabold leading-tight tracking-tight text-white"
          >
            Buy Airtime, Data &amp; Bills{' '}
            <span className="bg-gradient-to-r from-[#38bdf8] to-[#67e8f9] bg-clip-text text-transparent">
              with Ƀucks
            </span>
          </h2>

          {/* 4 Interactive 3D Service Tiles */}
          <div className="mt-4 grid grid-cols-4 gap-2">
            {SERVICES.map(({ label, page, Icon, iconBg, glow }) => (
              <button
                key={page}
                type="button"
                onClick={() => go(page)}
                className="group flex flex-col items-center rounded-2xl bg-white/[0.06] px-1.5 py-2.5 ring-1 ring-white/10 shadow-[0_4px_0_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.14)] transition hover:bg-white/[0.11] active:translate-y-[2px] active:shadow-none"
              >
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${iconBg} ${glow} ring-1 ring-white/30 transition group-hover:scale-105`}
                >
                  <Icon className="h-5 w-5 text-white" strokeWidth={2} />
                </span>
                <span className="mt-1.5 text-[11px] font-bold leading-tight text-white">
                  {label}
                </span>
              </button>
            ))}
          </div>

          {/* Supported Networks Strip */}
          <div className="mt-3.5 flex items-center justify-center gap-1.5">
            {NETWORKS.map((net) => (
              <span
                key={net.name}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide shadow-sm ${net.cls}`}
              >
                {net.name}
              </span>
            ))}
          </div>

          {/* Primary 3D CTA */}
          <button
            type="button"
            onClick={() => go('airtime')}
            className="mt-4 w-full rounded-2xl bg-gradient-to-r from-[#2563eb] via-[#3b82f6] to-[#7c3aed] py-3 text-sm font-bold text-white shadow-[0_5px_0_#1e3a8a,0_12px_24px_rgba(37,99,235,0.45),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:brightness-110 active:translate-y-[2px] active:shadow-[0_2px_0_#1e3a8a]"
          >
            Try Airtime &amp; Bills Now
          </button>

          <button
            type="button"
            onClick={dismiss}
            className="mt-2.5 text-xs font-medium text-white/55 transition hover:text-white/85"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  )
}
