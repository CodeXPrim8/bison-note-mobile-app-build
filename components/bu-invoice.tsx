'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChevronLeft, Download, Eye, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { SeasonalGreetingStub } from '@/components/season/seasonal-greeting-stub'
import {
  buildCapturedVoucherPdf,
  captureVoucherJpeg,
  capturedVoucherPdfBlob,
} from '@/lib/invoice/capture-pdf'
import {
  formatInvoiceBu,
  formatInvoiceNaira,
  formatInvoiceWhen,
  invoiceDirectionLabel,
  invoiceFileName,
  invoiceIsCredit,
  invoiceTypeLabel,
  invoicePdfBlob,
  invoiceShareText,
  type BuInvoice,
} from '@/lib/invoice/document'
import { resolveSeasonalGreeting, type SeasonalGreeting } from '@/lib/seasonal-greeting'

const VOUCHER_FOOTER = '1 ɃU = ₦1. This confirms a completed voucher transfer.'
const PAGE_WASH = '#eef3fb'

async function buildPdfFromVoucherNode(node: HTMLElement) {
  const shot = await captureVoucherJpeg(node, PAGE_WASH)
  const bytes = buildCapturedVoucherPdf({ ...shot, wash: PAGE_WASH })
  return capturedVoucherPdfBlob(bytes)
}

async function renderOffscreenVoucher(invoice: BuInvoice, greeting?: SeasonalGreeting) {
  const host = document.createElement('div')
  host.style.cssText =
    'position:fixed;left:-10000px;top:0;width:22rem;padding:24px;background:#eef3fb;z-index:-1;pointer-events:none;'
  document.body.appendChild(host)
  const root = createRoot(host)

  await new Promise<void>((resolve) => {
    root.render(
      <InvoiceVoucherCard
        invoice={invoice}
        wash={PAGE_WASH}
        greeting={greeting ?? resolveSeasonalGreeting()}
        freezeSlogan
      />,
    )
    window.setTimeout(() => resolve(), 280)
  })

  const node = host.querySelector('[data-voucher-export]') as HTMLElement | null
  if (!node) {
    root.unmount()
    host.remove()
    throw new Error('Voucher card failed to render for export')
  }

  try {
    // Give season art a beat to paint before snapshot/inlining.
    await new Promise<void>((resolve) => window.setTimeout(() => resolve(), 200))
    return await buildPdfFromVoucherNode(node)
  } finally {
    root.unmount()
    host.remove()
  }
}

async function invoiceExportPdfBlob(invoice: BuInvoice, node?: HTMLElement | null, greeting?: SeasonalGreeting) {
  try {
    if (node) return await buildPdfFromVoucherNode(node)
    return await renderOffscreenVoucher(invoice, greeting)
  } catch {
    // Fallback to drawn PDF if capture fails (rare on locked-down webviews).
    return invoicePdfBlob(invoice, greeting)
  }
}

async function downloadInvoice(invoice: BuInvoice, node?: HTMLElement | null, greeting?: SeasonalGreeting) {
  const blob = await invoiceExportPdfBlob(invoice, node, greeting)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = invoiceFileName(invoice)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

async function shareInvoice(invoice: BuInvoice, node?: HTMLElement | null, greeting?: SeasonalGreeting) {
  const text = invoiceShareText(invoice)
  const blob = await invoiceExportPdfBlob(invoice, node, greeting)
  const file = new File([blob], invoiceFileName(invoice), { type: 'application/pdf' })
  if (typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    await navigator.share({ title: `Ƀucks invoice ${invoice.number}`, text, files: [file] })
    return
  }
  if (typeof navigator.share === 'function') {
    await navigator.share({ title: `Ƀucks invoice ${invoice.number}`, text })
    return
  }
  await downloadInvoice(invoice, node, greeting)
}

/** On-screen ticket voucher — captured as-is into the downloaded PDF. */
export function InvoiceVoucherCard({
  invoice,
  wash = PAGE_WASH,
  greeting,
  freezeSlogan = false,
}: {
  invoice: BuInvoice
  /** Page color that fills the side notches (cut-out look). */
  wash?: string
  greeting?: SeasonalGreeting
  freezeSlogan?: boolean
}) {
  const stubRef = useRef<HTMLDivElement>(null)
  const [stubPx, setStubPx] = useState(200)

  useLayoutEffect(() => {
    const el = stubRef.current
    if (!el) return
    const update = () => setStubPx(Math.max(1, Math.round(el.getBoundingClientRect().height)))
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [greeting, invoice.number, freezeSlogan])

  const credit = invoiceIsCredit(invoice)
  const amountColor = credit ? '#4ade80' : '#f87171'
  const amountNairaColor = credit ? '#86efac' : '#fca5a5'
  const metaRows: Array<[string, string]> = [
    ['Invoice', invoice.number],
    ['Date', formatInvoiceWhen(invoice.issuedAt)],
    ['Type', invoiceTypeLabel(invoice)],
    ['Direction', invoiceDirectionLabel(invoice)],
    ['From', invoice.fromName || 'Ƀucks wallet'],
    ['To', invoice.toId ? `${invoice.toName} (${invoice.toId})` : invoice.toName || 'Recipient'],
  ]

  // Physical ticket silhouette — notches track the live stub height (no clipping).
  const notchR = 16
  const notchY = `calc(100% - ${stubPx}px)`
  const ticketMask = [
    `radial-gradient(circle ${notchR}px at 0px ${notchY}, transparent ${notchR - 0.5}px, #000 ${notchR}px)`,
    `radial-gradient(circle ${notchR}px at 100% ${notchY}, transparent ${notchR - 0.5}px, #000 ${notchR}px)`,
  ].join(', ')

  return (
    <div
      className="relative mx-auto w-full max-w-[22rem] px-5 py-3"
      data-voucher-export
      style={{ background: wash }}
    >
      <div
        className="relative text-white"
        style={{
          borderRadius: 16,
          background:
            'radial-gradient(120% 70% at 85% -5%, rgba(47,123,255,0.34) 0%, transparent 55%), radial-gradient(90% 50% at 10% 100%, rgba(34,224,255,0.14) 0%, transparent 45%), linear-gradient(165deg, #142a56 0%, #0b1733 48%, #07101f 100%)',
          WebkitMaskImage: ticketMask,
          maskImage: ticketMask,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskComposite: 'source-in',
          maskComposite: 'intersect',
          filter: 'drop-shadow(0 18px 28px rgba(7,16,31,0.42)) drop-shadow(0 0 0.7px rgba(120,150,190,0.95))',
        }}
      >
        {/* Main body */}
        <div className="relative px-5 pb-4 pt-5">
          <div
            className="pointer-events-none absolute inset-3 rounded-md opacity-80"
            style={{ border: '1.5px dotted rgba(126,160,212,0.55)' }}
          />

          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.28em]" style={{ color: 'var(--bu-cyan, #22e0ff)' }}>
                Ƀucks
              </p>
              <h3 className="mt-2 text-xl font-semibold tracking-tight">Transfer invoice</h3>
            </div>
            <span
              className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold"
              style={{
                background: 'rgba(34, 224, 255, 0.14)',
                color: '#7eecff',
                boxShadow: 'inset 0 0 0 1px rgba(34,224,255,0.28)',
              }}
            >
              {invoice.status || 'Paid'}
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
            <p className="text-xs text-white/55">{invoiceDirectionLabel(invoice)}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums" style={{ color: amountColor }}>
              {credit ? '+' : '−'}Ƀ&nbsp;{formatInvoiceBu(invoice.amountBu)}
            </p>
            <p className="mt-1 text-sm tabular-nums" style={{ color: amountNairaColor }}>
              {credit ? '+' : '−'}₦{formatInvoiceNaira(invoice.amountNaira)}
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
            {invoice.note ? (
              <div
                className="mt-3 rounded-2xl px-3 py-3"
                style={{
                  background: 'rgba(47,123,255,0.12)',
                  border: '1px solid rgba(47,123,255,0.22)',
                }}
              >
                <p className="text-xs text-white/50">Note</p>
                <p className="mt-1 font-medium text-white/90">{invoice.note}</p>
              </div>
            ) : null}
            <p className="pt-3 text-xs leading-relaxed text-white/40">{VOUCHER_FOOTER}</p>
          </div>
        </div>

        {/* Stub grows with content; notches follow via measured height */}
        <div ref={stubRef} className="relative flex flex-col px-5 pb-4 pt-0">
          <div className="relative z-10 mb-2.5 px-3">
            <div
              className="h-0 w-full border-t-[1.5px] border-dashed"
              style={{ borderColor: 'rgba(160,190,230,0.9)' }}
            />
          </div>
          <SeasonalGreetingStub greeting={greeting} freeze={freezeSlogan} />
          <p className="mt-2 text-center text-[10px] tracking-wide text-white/45">{invoice.number}</p>
        </div>
      </div>
    </div>
  )
}

export function BuInvoiceDialog({
  invoice,
  open,
  onOpenChange,
}: {
  invoice: BuInvoice | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [notice, setNotice] = useState<string | null>(null)
  if (!invoice) return null

  const node = () => cardRef.current?.querySelector('[data-voucher-export]') as HTMLElement | null

  async function onShare() {
    setNotice(null)
    try {
      await shareInvoice(invoice!, node())
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      await downloadInvoice(invoice!, node())
      setNotice('Sharing is not available here, so the invoice was downloaded.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="bu-no-scrollbar max-h-[92vh] gap-3 overflow-y-auto border px-4 pb-5 pt-3 sm:max-w-md sm:px-5"
        style={{
          background: `linear-gradient(180deg, #dfe8f7 0%, ${PAGE_WASH} 42%, #f7f9fc 100%)`,
          borderColor: 'rgba(47,123,255,0.22)',
          color: '#0b1733',
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex items-center gap-0.5 rounded-full py-1 pr-2 text-sm font-semibold text-[#0b1733]/75 transition hover:text-[#0b1733]"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2.4} />
            Back
          </button>
          <DialogTitle className="sr-only">Transfer invoice {invoice.number}</DialogTitle>
        </div>
        <div ref={cardRef}>
          <InvoiceVoucherCard invoice={invoice} wash={PAGE_WASH} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void onShare()}
            className="border-[#0b1733]/15 bg-white/70 text-[#0b1733] hover:bg-white"
          >
            <Share2 className="h-4 w-4" />
            Share
          </Button>
          <Button
            type="button"
            onClick={() => void downloadInvoice(invoice, node())}
            className="border-0 text-white hover:opacity-95"
            style={{
              background: 'linear-gradient(160deg, #4d8fff, #2f7bff)',
              boxShadow: '0 10px 24px rgba(47,123,255,0.35)',
            }}
          >
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </div>
        {notice ? <p className="text-xs text-[#0b1733]/50">{notice}</p> : null}
      </DialogContent>
    </Dialog>
  )
}

export function BuInvoiceActions({
  invoice,
  compact = false,
  showView = true,
}: {
  invoice: BuInvoice
  compact?: boolean
  showView?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  async function onShare() {
    setNotice(null)
    try {
      await shareInvoice(invoice)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      await downloadInvoice(invoice)
      setNotice('Sharing is not available here, so the invoice was downloaded.')
    }
  }

  return (
    <div className="space-y-2">
      <div
        className={`grid gap-2 ${compact ? (showView ? 'grid-cols-3' : 'grid-cols-2') : showView ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}
      >
        {showView ? (
          <Button type="button" variant="outline" onClick={() => setOpen(true)} className={compact ? 'px-2' : undefined}>
            <Eye className="h-4 w-4" />
            View
          </Button>
        ) : null}
        <Button type="button" variant="outline" onClick={() => void onShare()} className={compact ? 'px-2' : undefined}>
          <Share2 className="h-4 w-4" />
          Share
        </Button>
        <Button
          type="button"
          onClick={() => void downloadInvoice(invoice)}
          className={`border-0 text-white hover:opacity-95 ${compact ? 'px-2' : ''}`}
          style={{ background: 'linear-gradient(160deg, #4d8fff, #2f7bff)' }}
        >
          <Download className="h-4 w-4" />
          Download
        </Button>
      </div>
      {notice && <p className="text-xs text-muted-foreground">{notice}</p>}
      <BuInvoiceDialog invoice={invoice} open={open} onOpenChange={setOpen} />
    </div>
  )
}
