'use client'

import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Download, Eye, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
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
  invoiceFileName,
  invoiceKindLabel,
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
    window.setTimeout(() => resolve(), 120)
  })

  const node = host.querySelector('[data-voucher-export]') as HTMLElement | null
  if (!node) {
    root.unmount()
    host.remove()
    throw new Error('Voucher card failed to render for export')
  }

  try {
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
  const metaRows: Array<[string, string]> = [
    ['Invoice', invoice.number],
    ['Date', formatInvoiceWhen(invoice.issuedAt)],
    ['Type', invoiceKindLabel(invoice.kind)],
    ['From', invoice.fromName || 'Ƀucks wallet'],
    ['To', invoice.toId ? `${invoice.toName} (${invoice.toId})` : invoice.toName || 'Recipient'],
  ]

  return (
    <div
      className="relative mx-auto w-full max-w-[22rem] px-4 py-1"
      data-voucher-export
      style={{ background: wash }}
    >
      <div
        className="relative overflow-hidden text-white"
        style={{
          borderRadius: 14,
          background:
            'radial-gradient(120% 70% at 85% -5%, rgba(47,123,255,0.34) 0%, transparent 55%), radial-gradient(90% 50% at 10% 100%, rgba(34,224,255,0.14) 0%, transparent 45%), linear-gradient(165deg, #142a56 0%, #0b1733 48%, #07101f 100%)',
          boxShadow:
            '0 22px 44px rgba(7,16,31,0.4), 0 0 0 1px rgba(91,123,176,0.55), inset 0 1px 0 rgba(255,255,255,0.12)',
        }}
      >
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
            <p className="text-xs text-white/55">Amount</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
              Ƀ&nbsp;{formatInvoiceBu(invoice.amountBu)}
            </p>
            <p className="mt-1 text-sm tabular-nums" style={{ color: 'rgba(126, 236, 255, 0.85)' }}>
              ₦{formatInvoiceNaira(invoice.amountNaira)}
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

        <div className="relative z-10 px-7">
          <div className="h-0 w-full border-t border-dashed" style={{ borderColor: 'rgba(126,160,212,0.75)' }} />
        </div>

        <div className="relative px-5 pb-5 pt-3">
          <SeasonalGreetingStub greeting={greeting} freeze={freezeSlogan} />
          <p className="mt-2 text-center text-[10px] tracking-wide text-white/45">{invoice.number}</p>
        </div>
      </div>

      <span
        aria-hidden
        className="pointer-events-none absolute left-0 z-20 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          top: '78%',
          background: wash,
          boxShadow: 'inset 0 0 0 1px rgba(91,123,176,0.25)',
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 z-20 h-8 w-8 translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          top: '78%',
          background: wash,
          boxShadow: 'inset 0 0 0 1px rgba(91,123,176,0.25)',
        }}
      />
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
        className="max-h-[92vh] overflow-y-auto border sm:max-w-md"
        style={{
          background: `linear-gradient(180deg, #dfe8f7 0%, ${PAGE_WASH} 42%, #f7f9fc 100%)`,
          borderColor: 'rgba(47,123,255,0.22)',
          color: '#0b1733',
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-[#0b1733]">Invoice {invoice.number}</DialogTitle>
          <DialogDescription className="text-[#0b1733]/55">
            Ticket-shaped voucher. Share or download the PDF — same look as this preview.
          </DialogDescription>
        </DialogHeader>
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
