'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import {
  Banknote,
  PartyPopper,
  Percent,
  QrCode,
  Send,
  Smartphone,
  Sparkles,
  Ticket,
  Wifi,
  Zap,
} from 'lucide-react'
import { SprayCash } from '@/components/icons/spray-cash'
import { adMediaKind, getAdSlot } from '@/lib/admin/ad-slots'

type CampaignSlide = {
  id: string
  title: string
  body: string
  tags: Array<{ label: string; Icon: LucideIcon }>
  Icon: LucideIcon
  imageUrl?: string | null
  href?: string | null
  kind?: 'image' | 'video' | null
  customBanner?: 'cashback'
}

type AdCreative = {
  id: string
  title: string
  body?: string
  image_url?: string | null
  href?: string | null
}

const FALLBACK_SLIDES: CampaignSlide[] = [
  {
    id: 'cashback',
    title: '2% Cashback',
    body: 'Turn on cashback when you buy Airtime, Data, or Power — 2% back in ɃU',
    tags: [
      { label: 'Airtime', Icon: Smartphone },
      { label: 'Data', Icon: Wifi },
      { label: 'Power', Icon: Zap },
    ],
    Icon: Percent,
    customBanner: 'cashback',
  },
  {
    id: 'celebrate',
    title: 'Celebrate Better',
    body: 'Send ɃU to events — receive ceremonial notes for spraying',
    tags: [
      { label: 'Digital', Icon: Wifi },
      { label: 'Mobile', Icon: Smartphone },
    ],
    Icon: SprayCash,
  },
  {
    id: 'send',
    title: 'Send ɃU Instantly',
    body: 'Transfer to any Ƀucks account number or scan a receive QR',
    tags: [
      { label: 'Transfer', Icon: Send },
      { label: 'QR', Icon: QrCode },
    ],
    Icon: Send,
  },
  {
    id: 'spray',
    title: 'Spray the Moment',
    body: 'Fund your spray wallet and shower the celebrant at live events',
    tags: [
      { label: 'Events', Icon: PartyPopper },
      { label: 'Spray', Icon: SprayCash },
    ],
    Icon: PartyPopper,
  },
  {
    id: 'tip',
    title: 'Tip Without Cash',
    body: 'Scan and tip performers, hosts, and helpers in seconds',
    tags: [
      { label: 'Tip', Icon: SprayCash },
      { label: 'Scan', Icon: QrCode },
    ],
    Icon: QrCode,
  },
  {
    id: 'fund',
    title: 'Fund From Any Bank',
    body: 'Transfer Naira to your Ƀucks account — 1 ɃU = ₦1 lands automatically',
    tags: [
      { label: 'Bank', Icon: Banknote },
      { label: 'Top-up', Icon: Wifi },
    ],
    Icon: Banknote,
  },
  {
    id: 'tickets',
    title: 'Tickets in ɃU',
    body: 'Buy event tickets with your wallet and keep passes on your phone',
    tags: [
      { label: 'Tickets', Icon: Ticket },
      { label: 'Wallet', Icon: Smartphone },
    ],
    Icon: Ticket,
  },
]

const ROTATE_MS = 8500
const SLOT_ID = 'app_campaign'
const slotSpec = getAdSlot(SLOT_ID)

export function SmartCampaign() {
  const [ads, setAds] = useState<AdCreative[]>([])
  const [index, setIndex] = useState(0)
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    fetch(`/api/ads?slot=${encodeURIComponent(SLOT_ID)}`)
      .then(async (res) => {
        const json = await res.json()
        if (json.status) setAds((json.data?.ads ?? []) as AdCreative[])
      })
      .catch(() => undefined)
  }, [])

  const slides = useMemo<CampaignSlide[]>(() => {
    const withMedia = ads.filter((ad) => ad.image_url)
    if (withMedia.length) {
      return withMedia.map((ad) => ({
        id: ad.id,
        title: ad.title || 'Campaign',
        body: ad.body || '',
        tags: [],
        Icon: Sparkles,
        imageUrl: ad.image_url,
        href: ad.href,
        kind: adMediaKind(ad.image_url),
      }))
    }
    return FALLBACK_SLIDES
  }, [ads])

  useEffect(() => {
    setIndex(0)
  }, [slides.length])

  useEffect(() => {
    if (slides.length < 2) return
    const timer = window.setInterval(() => {
      setVisible(false)
      window.setTimeout(() => {
        setIndex((current) => (current + 1) % slides.length)
        setVisible(true)
      }, 220)
    }, ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [slides.length])

  const slide = slides[index] ?? slides[0]
  if (!slide) return null

  const hasMedia = Boolean(slide.imageUrl)
  const SlideIcon = slide.Icon
  const frameStyle = slotSpec
    ? { aspectRatio: `${slotSpec.width} / ${slotSpec.height}` }
    : { height: '12rem' }

  const card = (
    <div className="bu-campaign relative overflow-hidden rounded-[24px] text-white" style={frameStyle}>
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {hasMedia && slide.kind === 'video' ? (
          <video
            key={slide.id}
            src={slide.imageUrl ?? undefined}
            className="h-full w-full object-cover"
            autoPlay
            muted
            loop
            playsInline
          />
        ) : null}
        {hasMedia && slide.kind === 'image' ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={slide.id}
            src={slide.imageUrl ?? undefined}
            alt={slide.title}
            className="h-full w-full object-cover"
          />
        ) : null}
        {!hasMedia && slide.customBanner === 'cashback' ? (
          <div className="absolute inset-0 overflow-hidden bg-gradient-to-br from-[#0b1733] via-[#1b1f56] to-[#3b1557]">
            {/* Soft ambient glows */}
            <div className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 rounded-full bg-[#ff5fa2]/30 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-10 left-1/3 h-36 w-36 rounded-full bg-[#38bdf8]/25 blur-2xl" />

            <div className="relative flex h-full items-center justify-between gap-3 p-5 pb-8">
              {/* Left copy */}
              <div className="z-[1] flex max-w-[54%] flex-col justify-center space-y-2">
                <h4 className="text-xl font-extrabold leading-tight tracking-tight text-white">
                  2% Cashback
                </h4>
                <p className="text-xs leading-snug text-white/80">
                  Toggle cashback on Airtime, Data, or Power and get 2% back.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {slide.tags.map((tag) => (
                    <span
                      key={`${slide.id}-${tag.label}`}
                      className="bu-glass-dark inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                    >
                      <tag.Icon className="h-3 w-3" />
                      {tag.label}
                    </span>
                  ))}
                </div>
              </div>

              {/* Right 3D Voucher Ticket (template-inspired) */}
              <div className="relative flex shrink-0 items-center justify-center pr-1">
                {/* Floating green ON toggle (top-right) */}
                <div className="pointer-events-none absolute -right-1 -top-3 z-20 flex h-5 w-10 rotate-[8deg] items-center justify-end rounded-full bg-gradient-to-r from-[#86efac] to-[#4ade80] p-0.5 shadow-[0_6px_14px_rgba(74,222,128,0.45)] ring-2 ring-white/80">
                  <span className="h-3.5 w-3.5 rounded-full bg-white shadow-sm" />
                </div>

                {/* Floating 4-point sparkle (bottom-left) */}
                <svg
                  viewBox="0 0 32 32"
                  className="pointer-events-none absolute -bottom-2 -left-3 z-20 h-6 w-6 drop-shadow-[0_4px_8px_rgba(56,189,248,0.5)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="cbStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#6ee7b7" />
                      <stop offset="55%" stopColor="#38bdf8" />
                      <stop offset="100%" stopColor="#6366f1" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M16 2 C17.5 11, 21 14.5, 30 16 C21 17.5, 17.5 21, 16 30 C14.5 21, 11 17.5, 2 16 C11 14.5, 14.5 11, 16 2 Z"
                    fill="url(#cbStarGrad)"
                  />
                </svg>

                {/* Floating warm flame/bolt badge (bottom-right) */}
                <div className="pointer-events-none absolute -bottom-2 -right-1 z-20 flex h-7 w-7 rotate-[10deg] items-center justify-center rounded-full bg-gradient-to-br from-[#fb7185] via-[#f97316] to-[#facc15] shadow-[0_6px_14px_rgba(249,115,22,0.5)] ring-2 ring-white/70">
                  <Zap className="h-3.5 w-3.5 fill-white text-white" />
                </div>

                {/* Main 3D Pink Voucher Card */}
                <div className="relative w-[142px] -rotate-[4deg] rounded-2xl bg-gradient-to-br from-[#ff7eb6] via-[#ff529c] to-[#d9368b] p-3 text-white shadow-[0_14px_28px_rgba(0,0,0,0.45),inset_0_2px_0_rgba(255,255,255,0.45)] ring-1 ring-white/30">
                  {/* Left & right ticket notches */}
                  <span className="pointer-events-none absolute -left-2 top-[63%] h-4 w-4 -translate-y-1/2 rounded-full bg-[#1b1f56]" />
                  <span className="pointer-events-none absolute -right-2 top-[63%] h-4 w-4 -translate-y-1/2 rounded-full bg-[#331757]" />

                  {/* 2% + CASHBACK pill */}
                  <div className="flex items-center justify-center gap-1 pt-0.5">
                    <span className="text-[36px] font-black leading-none tracking-tight text-[#fff5f9] drop-shadow-[0_3px_0_rgba(157,23,77,0.55)]">
                      2
                    </span>
                    <div className="flex flex-col items-start">
                      <span className="text-[18px] font-black leading-none text-[#fff5f9] drop-shadow-[0_2px_0_rgba(157,23,77,0.5)]">
                        %
                      </span>
                      <span className="mt-0.5 whitespace-nowrap rounded-md bg-[#9d174d]/75 px-1.5 py-[2px] text-[7px] font-extrabold uppercase tracking-wide text-white shadow-inner">
                        CASHBACK ›
                      </span>
                    </div>
                  </div>

                  {/* Dashed tear line */}
                  <div className="my-2 border-t border-dashed border-white/45" />

                  {/* Barcode + Bucks mark */}
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <div className="flex h-3.5 items-end gap-[2px] opacity-80" aria-hidden="true">
                      <span className="h-full w-[2px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[1px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[3px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[1px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[2px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[1px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[2px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[3px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[1px] rounded-full bg-[#831843]" />
                      <span className="h-full w-[2px] rounded-full bg-[#831843]" />
                    </div>
                    <span className="text-[8px] font-extrabold tracking-wider text-white/95">
                      ɃUCKS
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : !hasMedia ? (
          <div className="absolute inset-0 flex flex-col justify-between p-5 pb-8">
            <div className="bu-glass-dark absolute right-5 top-5 flex h-12 w-12 items-center justify-center rounded-2xl">
              <SlideIcon className="h-6 w-6 text-white/90" strokeWidth={1.8} />
            </div>
            <div className="space-y-2 pr-16">
              <h4 className="text-xl font-bold leading-tight">{slide.title}</h4>
              <p className="text-sm leading-snug text-white/75">{slide.body}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {slide.tags.map((tag) => (
                  <span
                    key={`${slide.id}-${tag.label}`}
                    className="bu-glass-dark inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
                  >
                    <tag.Icon className="h-3.5 w-3.5" />
                    {tag.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ) : slide.title || slide.body ? (
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-5 pb-8 pt-10">
            {slide.title ? <p className="text-base font-semibold text-white">{slide.title}</p> : null}
            {slide.body ? <p className="mt-0.5 text-sm text-white/80">{slide.body}</p> : null}
          </div>
        ) : null}
      </div>

      {slides.length > 1 ? (
        <div className="absolute bottom-3 right-5 z-[1] flex gap-1.5">
          {slides.map((item, i) => (
            <span
              key={item.id}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/35'
              }`}
            />
          ))}
        </div>
      ) : null}
    </div>
  )

  return (
    <div className="px-4">
      <h3 className="mb-4 text-lg font-bold">Campaign Updates</h3>
      {slide.href ? (
        <Link href={slide.href} className="block">
          {card}
        </Link>
      ) : (
        card
      )}
    </div>
  )
}
