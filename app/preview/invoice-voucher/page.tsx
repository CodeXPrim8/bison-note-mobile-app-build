'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Download } from 'lucide-react'
import { InvoiceVoucherCard } from '@/components/bu-invoice'
import { Button } from '@/components/ui/button'
import {
  buildCapturedVoucherPdf,
  captureVoucherJpeg,
  capturedVoucherPdfBlob,
} from '@/lib/invoice/capture-pdf'
import { invoiceFileName, sampleVoucherInvoice } from '@/lib/invoice/document'
import {
  SEASONAL_GREETINGS,
  resolveSeasonalGreeting,
  type SeasonalGreetingId,
} from '@/lib/seasonal-greeting'

const WASH = '#eef3fb'

const PREVIEW_IDS: SeasonalGreetingId[] = [
  'christmas',
  'valentine',
  'mothers_day',
  'fathers_day',
  'ramadan',
  'eid',
  'easter',
  'always',
]

export default function InvoiceVoucherPreviewPage() {
  const invoice = sampleVoucherInvoice
  const cardWrapRef = useRef<HTMLDivElement>(null)
  const [greetingId, setGreetingId] = useState<SeasonalGreetingId | 'auto'>('auto')
  const [busy, setBusy] = useState(false)

  const active = useMemo(() => {
    if (greetingId === 'auto') return resolveSeasonalGreeting()
    return SEASONAL_GREETINGS[greetingId]
  }, [greetingId])

  async function buildExportBlob() {
    const node = cardWrapRef.current?.querySelector('[data-voucher-export]') as HTMLElement | null
    if (!node) throw new Error('Voucher card not ready')
    const shot = await captureVoucherJpeg(node, WASH)
    const bytes = buildCapturedVoucherPdf({ ...shot, wash: WASH })
    return { blob: capturedVoucherPdfBlob(bytes), bytes }
  }

  useEffect(() => {
    const w = window as Window & { __bucksExportVoucherPdf?: () => Promise<string> }
    w.__bucksExportVoucherPdf = async () => {
      const node = cardWrapRef.current?.querySelector('[data-voucher-export]') as HTMLElement | null
      if (!node) throw new Error('Voucher card not ready')
      const shot = await captureVoucherJpeg(node, WASH)
      const bytes = buildCapturedVoucherPdf({ ...shot, wash: WASH })
      let binary = ''
      for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!)
      return btoa(binary)
    }
    return () => {
      delete w.__bucksExportVoucherPdf
    }
  }, [])

  async function exportPdf(openAfter = false) {
    setBusy(true)
    try {
      const { blob } = await buildExportBlob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      if (openAfter) {
        link.target = '_blank'
        link.rel = 'noopener'
      } else {
        link.download = invoiceFileName(invoice)
      }
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main
      className="min-h-screen px-4 py-10 sm:px-8"
      style={{
        background: `radial-gradient(70% 45% at 50% 0%, rgba(47,123,255,0.14), transparent 60%), linear-gradient(180deg, #d9e4f6 0%, ${WASH} 45%, #f8fafc 100%)`,
        color: '#0b1733',
      }}
    >
      <div className="mx-auto mb-6 max-w-md text-center">
        <p className="text-xs font-semibold tracking-[0.28em]" style={{ color: '#2f7bff' }}>
          Ƀucks
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Ticket voucher preview</h1>
        <p className="mt-2 text-sm text-[#0b1733]/55">
          Download now captures this exact card — notches, seasonal stub, and all — into the PDF.
        </p>
      </div>

      <div className="mx-auto mb-5 flex max-w-lg flex-wrap justify-center gap-1.5">
        <button
          type="button"
          onClick={() => setGreetingId('auto')}
          className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${
            greetingId === 'auto' ? 'bg-[#2f7bff] text-white' : 'bg-white/80 text-[#0b1733]/70'
          }`}
        >
          Auto · {active.label}
        </button>
        {PREVIEW_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setGreetingId(id)}
            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${
              greetingId === id ? 'bg-[#2f7bff] text-white' : 'bg-white/80 text-[#0b1733]/70'
            }`}
          >
            {SEASONAL_GREETINGS[id].label}
          </button>
        ))}
      </div>

      <div className="mx-auto flex max-w-md flex-col items-center gap-5">
        <div ref={cardWrapRef} className="w-full">
          <InvoiceVoucherCard invoice={invoice} wash={WASH} greeting={active} freezeSlogan />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            disabled={busy}
            onClick={() => void exportPdf(false)}
            className="border-0 text-white hover:opacity-95"
            style={{
              background: 'linear-gradient(160deg, #4d8fff, #2f7bff)',
              boxShadow: '0 10px 24px rgba(47,123,255,0.35)',
            }}
          >
            <Download className="h-4 w-4" />
            {busy ? 'Building…' : 'Download PDF'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            className="border-[#0b1733]/15 bg-white/70 text-[#0b1733] hover:bg-white"
            onClick={() => void exportPdf(true)}
          >
            Open PDF
          </Button>
        </div>
      </div>
    </main>
  )
}
