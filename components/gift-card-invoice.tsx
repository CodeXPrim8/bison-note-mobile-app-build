'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { formatBu } from '@/lib/bu-rate'
import {
  formatInvoiceNaira,
  formatInvoiceWhen,
} from '@/lib/invoice/document'
import {
  giftCardTheme,
  type GiftCardBrandId,
} from '@/lib/vtu/gift-cards'

export type GiftCardInvoiceData = {
  number: string
  issuedAt: string
  brandId: GiftCardBrandId
  brandName: string
  brandLogo: string
  planName: string
  planDetail: string
  amountBu: number
  redeemCode: string
  demo?: boolean
}

const BUCKS_LOGO = '/brands/bucks-logo.png'
const PAGE_WASH = '#eef3fb'

export function GiftCardInvoiceCard({
  invoice,
  wash = PAGE_WASH,
}: {
  invoice: GiftCardInvoiceData
  wash?: string
}) {
  const stubRef = useRef<HTMLDivElement>(null)
  const [stubPx, setStubPx] = useState(140)
  const theme = giftCardTheme(invoice.brandId)

  useLayoutEffect(() => {
    const el = stubRef.current
    if (!el) return
    const update = () => setStubPx(Math.max(1, Math.round(el.getBoundingClientRect().height)))
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [invoice.number, invoice.brandId, invoice.planName])

  const notchR = 16
  const notchY = `calc(100% - ${stubPx}px)`
  const ticketMask = [
    `radial-gradient(circle ${notchR}px at 0px ${notchY}, transparent ${notchR - 0.5}px, #000 ${notchR}px)`,
    `radial-gradient(circle ${notchR}px at 100% ${notchY}, transparent ${notchR - 0.5}px, #000 ${notchR}px)`,
  ].join(', ')

  const metaRows: Array<[string, string]> = [
    ['Invoice', invoice.number],
    ['Date', formatInvoiceWhen(invoice.issuedAt)],
    ['Type', `Gift card · ${invoice.brandName}`],
    ['Plan', invoice.planName],
    ['Details', invoice.planDetail],
    ['From', 'Ƀucks wallet'],
  ]

  return (
    <div className="relative mx-auto w-full max-w-[22rem] px-1 py-1" data-gift-voucher style={{ background: wash }}>
      <div
        className="relative text-white"
        style={{
          borderRadius: 16,
          background: `radial-gradient(120% 70% at 85% -5%, ${theme.glow} 0%, transparent 55%), radial-gradient(90% 50% at 10% 100%, ${theme.glow2} 0%, transparent 45%), linear-gradient(165deg, ${theme.ticketA} 0%, ${theme.ticketB} 48%, ${theme.ticketC} 100%)`,
          WebkitMaskImage: ticketMask,
          maskImage: ticketMask,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskComposite: 'source-in',
          maskComposite: 'intersect',
          filter: 'drop-shadow(0 18px 28px rgba(7,16,31,0.42))',
        }}
      >
        <div className="relative px-5 pb-4 pt-5">
          <div
            className="pointer-events-none absolute inset-3 rounded-md opacity-80"
            style={{ border: '1.5px dotted rgba(255,255,255,0.22)' }}
          />

          <div className="relative flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 overflow-hidden rounded-lg bg-black ring-1 ring-white/15">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={BUCKS_LOGO} alt="Bucks" className="h-full w-full object-cover" />
                </span>
                <p className="text-[11px] font-semibold tracking-[0.28em]" style={{ color: theme.accent }}>
                  Ƀucks
                </p>
              </div>
              <h3 className="mt-2 text-xl font-semibold tracking-tight">{invoice.brandName} invoice</h3>
            </div>
            <span
              className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                background: `${theme.accent}29`,
                color: theme.accent,
                boxShadow: `inset 0 0 0 1px ${theme.accent}4d`,
              }}
            >
              Paid
            </span>
          </div>

          <div
            className="relative mt-5 rounded-2xl px-4 py-4"
            style={{
              background: 'linear-gradient(165deg, rgba(255,255,255,0.12), rgba(255,255,255,0.05))',
              border: '1px solid rgba(255,255,255,0.14)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)',
            }}
          >
            <p className="text-xs text-white/55">Amount</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              Ƀ&nbsp;{formatBu(invoice.amountBu)}
            </p>
            <p className="mt-1 text-sm tabular-nums" style={{ color: theme.accent }}>
              ₦{formatInvoiceNaira(invoice.amountBu)}
            </p>
          </div>

          <div className="relative mt-4 space-y-0 text-sm">
            {metaRows.map(([label, value]) => (
              <div
                key={label}
                className="flex items-start justify-between gap-4 border-b py-2.5 first:pt-0"
                style={{ borderColor: 'rgba(255,255,255,0.08)' }}
              >
                <span className="text-white/45">{label}</span>
                <span className="max-w-[62%] text-right font-medium text-white/95">{value}</span>
              </div>
            ))}

            <div
              className="mt-3 rounded-2xl px-3 py-3"
              style={{
                background: `${theme.accent}1f`,
                border: `1px solid ${theme.accent}3d`,
              }}
            >
              <p className="text-xs text-white/50">Redeem code</p>
              <p className="mt-1 break-all font-mono text-sm font-bold tracking-wide text-white">
                {invoice.redeemCode}
              </p>
              {invoice.demo ? (
                <p className="mt-2 text-[11px] text-white/45">
                  Preview code — live codes unlock when the gift-card supplier is connected.
                </p>
              ) : null}
            </div>

            <p className="pt-3 text-xs leading-relaxed text-white/40">
              1 ɃU = ₦1. This confirms a completed gift card purchase on Ƀucks.
            </p>
          </div>
        </div>

        <div ref={stubRef} className="relative flex flex-col px-5 pb-4 pt-0">
          <div className="relative z-10 mb-2.5 px-3">
            <div
              className="h-0 w-full border-t-[1.5px] border-dashed"
              style={{ borderColor: 'rgba(255,255,255,0.35)' }}
            />
          </div>
          <div
            className="flex items-center gap-3 rounded-2xl px-3 py-3"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            <span className="inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-white/90 p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={invoice.brandLogo} alt="" className="h-full w-full object-contain" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{invoice.brandName}</p>
              <p className="truncate text-[11px] text-white/55">
                {invoice.planName} · {invoice.planDetail}
              </p>
            </div>
          </div>
          <p className="mt-2 text-center text-[10px] tracking-wide text-white/45">{invoice.number}</p>
        </div>
      </div>
    </div>
  )
}

export function giftCardShareText(invoice: GiftCardInvoiceData) {
  return [
    `Ƀucks · ${invoice.brandName} ${invoice.planName}`,
    `Paid ${formatBu(invoice.amountBu)} ɃU (₦${formatInvoiceNaira(invoice.amountBu)})`,
    `Redeem code: ${invoice.redeemCode}`,
    `Invoice: ${invoice.number}`,
    '1 ɃU = ₦1',
  ].join('\n')
}
