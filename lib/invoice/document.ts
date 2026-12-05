import {
  getActiveSeasonalGreeting,
  seasonalSlogan,
  type SeasonalGreeting,
} from '@/lib/seasonal-greeting'

export type BuInvoiceKind = 'transfer' | 'tip' | 'spray' | 'bank'

export type BuInvoiceDirection = 'credit' | 'debit'

export type BuInvoice = {
  number: string
  issuedAt: string
  kind: BuInvoiceKind
  fromName: string
  toName: string
  toId?: string
  amountBu: number
  amountNaira: number
  note?: string
  status?: string
  /** Overrides invoiceKindLabel(kind) on the voucher when set. */
  typeLabel?: string
  /** Wallet flow for the viewer — credit = money in, debit = money out. */
  direction?: BuInvoiceDirection
}

/** Physical ticket voucher size in PDF points (1pt = 1/72"). */
export const VOUCHER_CARD = {
  width: 360,
  height: 600,
  /** Corner radius of the ticket body. */
  radius: 14,
  /** Semi-circle notch radius (side cutouts). */
  notchRadius: 16,
  /** Distance from bottom of page to notch center (= stub height midline). */
  notchCenterY: 152,
  margin: 28,
} as const

export function invoiceNumberFromId(id: string) {
  const compact = id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase()
  return `BU-${compact || 'RECEIPT'}`
}

export function invoiceKindLabel(kind: BuInvoiceKind) {
  if (kind === 'tip') return 'Tip'
  if (kind === 'spray') return 'Event spray'
  if (kind === 'bank') return 'Send to bank'
  return 'BU transfer'
}

export function invoiceTypeLabel(invoice: Pick<BuInvoice, 'kind' | 'typeLabel'>) {
  const custom = invoice.typeLabel?.trim()
  if (custom) return custom
  return invoiceKindLabel(invoice.kind)
}

export function invoiceIsCredit(invoice: Pick<BuInvoice, 'direction'>) {
  return invoice.direction === 'credit'
}

export function invoiceDirectionLabel(invoice: Pick<BuInvoice, 'direction'>) {
  return invoiceIsCredit(invoice) ? 'Credit' : 'Debit'
}

export function invoiceFileName(invoice: BuInvoice) {
  return `${invoice.number}.pdf`
}

export function invoiceShareText(invoice: BuInvoice) {
  const when = formatInvoiceWhen(invoice.issuedAt)
  const lines = [
    `Bucks invoice ${invoice.number}`,
    `Status: ${invoice.status || 'Paid'}`,
    `Type: ${invoiceTypeLabel(invoice)}`,
    `Direction: ${invoiceDirectionLabel(invoice)}`,
    `From: ${invoice.fromName || 'Bucks wallet'}`,
    `To: ${invoice.toName || 'Recipient'}`,
    `Amount: ${invoiceIsCredit(invoice) ? '+' : '−'}${formatInvoiceBu(invoice.amountBu)} BU (N${formatInvoiceNaira(invoice.amountNaira)})`,
    `Date: ${when}`,
  ]
  if (invoice.note) lines.push(`Note: ${invoice.note}`)
  return lines.join('\n')
}

export function formatInvoiceWhen(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatInvoiceBu(value: number) {
  return value.toLocaleString('en-NG', { maximumFractionDigits: 2 })
}

export function formatInvoiceNaira(value: number) {
  return value.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function pdfEscape(value: string) {
  return value.replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function rgb(hex: string) {
  const clean = hex.replace('#', '')
  const n = Number.parseInt(clean, 16)
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  return `${r.toFixed(4)} ${g.toFixed(4)} ${b.toFixed(4)}`
}

function approxTextWidth(text: string, fontSize: number, bold = false) {
  return text.length * fontSize * (bold ? 0.58 : 0.5)
}

function wrapWords(text: string, fontSize: number, maxWidth: number, bold = false) {
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length === 0) return ['']
  const lines: string[] = []
  let current = words[0]
  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`
    if (approxTextWidth(next, fontSize, bold) <= maxWidth) {
      current = next
    } else {
      lines.push(current)
      current = words[i]
    }
  }
  lines.push(current)
  return lines
}

function cornerArc(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) {
  // Approximate quarter-circle with cubic using kappa
  return `${x1.toFixed(2)} ${y1.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)} ${x3.toFixed(2)} ${y3.toFixed(2)} c`
}

/** Classic ticket silhouette: rounded rect + inward semicircle notches. */
function ticketSilhouettePath(w: number, h: number, r: number, notchR: number, notchY: number) {
  const k = 0.5522847498
  const nrk = notchR * k
  const rk = r * k
  // Clockwise from bottom-left
  return [
    `${r.toFixed(2)} 0 m`,
    `${(w - r).toFixed(2)} 0 l`,
    // bottom-right corner
    cornerArc(w - r + rk, 0, w, rk, w, r),
    // right edge up to bottom of right notch
    `${w.toFixed(2)} ${(notchY - notchR).toFixed(2)} l`,
    // right notch: south → west → north (cut inward)
    cornerArc(w - nrk, notchY - notchR, w - notchR, notchY - nrk, w - notchR, notchY),
    cornerArc(w - notchR, notchY + nrk, w - nrk, notchY + notchR, w, notchY + notchR),
    // right edge to top
    `${w.toFixed(2)} ${(h - r).toFixed(2)} l`,
    // top-right corner
    cornerArc(w, h - r + rk, w - r + rk, h, w - r, h),
    `${r.toFixed(2)} ${h.toFixed(2)} l`,
    // top-left corner
    cornerArc(r - rk, h, 0, h - r + rk, 0, h - r),
    // left edge down to top of left notch
    `0 ${(notchY + notchR).toFixed(2)} l`,
    // left notch: north → east → south (cut inward)
    cornerArc(nrk, notchY + notchR, notchR, notchY + nrk, notchR, notchY),
    cornerArc(notchR, notchY - nrk, nrk, notchY - notchR, 0, notchY - notchR),
    // left edge to bottom
    `0 ${r.toFixed(2)} l`,
    // bottom-left corner
    cornerArc(0, r - rk, r - rk, 0, r, 0),
    'h',
  ].join('\n')
}

function drawText(
  commands: string[],
  text: string,
  x: number,
  y: number,
  font: 'F1' | 'F2',
  size: number,
  color: string,
) {
  commands.push(`${color} rg`)
  commands.push(`BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfEscape(text)}) Tj ET`)
}

function drawTextRight(
  commands: string[],
  text: string,
  rightX: number,
  y: number,
  font: 'F1' | 'F2',
  size: number,
  color: string,
  bold = font === 'F2',
) {
  drawText(commands, text, rightX - approxTextWidth(text, size, bold), y, font, size, color)
}

function drawTextCentered(
  commands: string[],
  text: string,
  centerX: number,
  y: number,
  font: 'F1' | 'F2',
  size: number,
  color: string,
  bold = font === 'F2',
) {
  drawText(commands, text, centerX - approxTextWidth(text, size, bold) / 2, y, font, size, color)
}

function drawDashedLine(commands: string[], x1: number, x2: number, y: number, color: string) {
  commands.push(`${color} RG`)
  commands.push('0.9 w')
  commands.push('[3.2 2.6] 0 d')
  commands.push(`${x1.toFixed(2)} ${y.toFixed(2)} m ${x2.toFixed(2)} ${y.toFixed(2)} l S`)
  commands.push('[] 0 d')
}

function drawDottedFrame(commands: string[], x: number, y: number, w: number, h: number, color: string) {
  const step = 7
  const size = 1.35
  commands.push(`${color} rg`)
  for (let px = x; px <= x + w; px += step) {
    commands.push(`${px.toFixed(2)} ${y.toFixed(2)} ${size} ${size} re f`)
    commands.push(`${px.toFixed(2)} ${(y + h).toFixed(2)} ${size} ${size} re f`)
  }
  for (let py = y; py <= y + h; py += step) {
    commands.push(`${x.toFixed(2)} ${py.toFixed(2)} ${size} ${size} re f`)
    commands.push(`${(x + w).toFixed(2)} ${py.toFixed(2)} ${size} ${size} re f`)
  }
}

function ascii(text: string) {
  return new TextEncoder().encode(text)
}

function concatBytes(parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function readJpegSize(data: Uint8Array): { width: number; height: number } | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null
  let i = 2
  while (i < data.length - 8) {
    if (data[i] !== 0xff) {
      i += 1
      continue
    }
    const marker = data[i + 1]
    if (marker === 0xd9 || marker === 0xda) break
    const size = (data[i + 2] << 8) + data[i + 3]
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = (data[i + 5] << 8) + data[i + 6]
      const width = (data[i + 7] << 8) + data[i + 8]
      return { width, height }
    }
    i += 2 + size
  }
  return null
}

/** Ticket-shaped Bucks transfer voucher PDF. */
export function buildInvoicePdf(
  invoice: BuInvoice,
  options?: { season?: SeasonalGreeting; artJpeg?: Uint8Array | null },
): Uint8Array {
  const season = options?.season ?? getActiveSeasonalGreeting()
  const slogan = seasonalSlogan(season)
  const artJpeg = options?.artJpeg ?? null
  const jpegSize = artJpeg ? readJpegSize(artJpeg) : null
  const hasArt = Boolean(artJpeg && jpegSize)

  const { width: W, height: H, radius, notchRadius, notchCenterY, margin } = VOUCHER_CARD
  const cyan = rgb(season.accent)
  const cyanSoft = rgb(season.accentSoft)
  const white = rgb('#ffffff')
  const muted = rgb('#9aa6bd')
  const line = rgb('#3a4f73')
  const navyDeep = rgb('#07101f')
  const navy = rgb('#0b1733')
  const navyMid = rgb(season.panelFrom)
  const amountFill = rgb('#122748')
  const pageBg = rgb('#eef3fb')
  const borderSoft = rgb('#5b7bb0')
  const credit = invoiceIsCredit(invoice)
  const amountColor = credit ? rgb('#4ade80') : rgb('#f87171')
  const amountNairaColor = credit ? rgb('#86efac') : rgb('#fca5a5')

  const status = (invoice.status || 'Paid').slice(0, 26)
  const toValue = invoice.toId
    ? `${invoice.toName || 'Recipient'} (${invoice.toId})`
    : invoice.toName || 'Recipient'
  const fromValue = invoice.fromName || 'Bucks wallet'
  const rows: Array<[string, string]> = [
    ['Invoice', invoice.number],
    ['Date', formatInvoiceWhen(invoice.issuedAt)],
    ['Type', invoiceTypeLabel(invoice)],
    ['Direction', invoiceDirectionLabel(invoice)],
    ['From', fromValue],
    ['To', toValue],
  ]
  if (invoice.note) rows.push(['Note', invoice.note.slice(0, 100)])

  const commands: string[] = []

  // Page wash (shows through notches = cut-out ticket look)
  commands.push(`${pageBg} rg`)
  commands.push(`0 0 ${W} ${H} re f`)

  // Ticket body (exact notched silhouette)
  const silhouette = ticketSilhouettePath(W, H, radius, notchRadius, notchCenterY)
  commands.push(`${navy} rg`)
  commands.push(silhouette)
  commands.push('f')

  // Soft top glow, clipped to ticket
  commands.push('q')
  commands.push(silhouette)
  commands.push('W n')
  commands.push(`${navyMid} rg`)
  commands.push(`0 ${(H - 150).toFixed(2)} ${W.toFixed(2)} 150 re f`)
  commands.push(`${navyDeep} rg`)
  commands.push(`0 0 ${W.toFixed(2)} ${(notchCenterY + 8).toFixed(2)} re f`)
  commands.push('Q')

  // Outer stroke
  commands.push(`${borderSoft} RG`)
  commands.push('1.15 w')
  commands.push(silhouette)
  commands.push('S')

  const contentLeft = margin
  const contentRight = W - margin
  const contentWidth = contentRight - contentLeft
  const mainBottom = notchCenterY + notchRadius + 10

  // Dotted decorative frame in main body
  drawDottedFrame(commands, 18, mainBottom, W - 36, H - mainBottom - 18, rgb('#6f8ec4'))

  // Brand + status
  let y = H - 40
  drawText(commands, 'BUCKS', contentLeft, y, 'F2', 10, cyan)
  const badgePadX = 9
  const badgeFont = 7.5
  const badgeW = approxTextWidth(status, badgeFont, true) + badgePadX * 2
  const badgeH = 16
  const badgeX = contentRight - badgeW
  const badgeY = y - 3
  commands.push(`${rgb('#123247')} rg`)
  commands.push(
    `${badgeX.toFixed(2)} ${badgeY.toFixed(2)} ${badgeW.toFixed(2)} ${badgeH.toFixed(2)} re f`,
  )
  commands.push(`${cyan} RG`)
  commands.push('0.7 w')
  commands.push(
    `${badgeX.toFixed(2)} ${badgeY.toFixed(2)} ${badgeW.toFixed(2)} ${badgeH.toFixed(2)} re S`,
  )
  drawText(commands, status, badgeX + badgePadX, badgeY + 4.5, 'F2', badgeFont, cyanSoft)

  y -= 26
  drawText(commands, 'Transfer invoice', contentLeft, y, 'F2', 17, white)

  // Amount panel
  y -= 16
  const amountBoxH = 72
  const amountBoxY = y - amountBoxH
  commands.push(`${amountFill} rg`)
  // rounded-ish amount box via path
  const ar = 12
  commands.push(
    [
      `${(contentLeft + ar).toFixed(2)} ${amountBoxY.toFixed(2)} m`,
      `${(contentRight - ar).toFixed(2)} ${amountBoxY.toFixed(2)} l`,
      cornerArc(contentRight - ar + ar * 0.55, amountBoxY, contentRight, amountBoxY + ar * 0.55, contentRight, amountBoxY + ar),
      `${contentRight.toFixed(2)} ${(amountBoxY + amountBoxH - ar).toFixed(2)} l`,
      cornerArc(contentRight, amountBoxY + amountBoxH - ar + ar * 0.55, contentRight - ar + ar * 0.55, amountBoxY + amountBoxH, contentRight - ar, amountBoxY + amountBoxH),
      `${(contentLeft + ar).toFixed(2)} ${(amountBoxY + amountBoxH).toFixed(2)} l`,
      cornerArc(contentLeft + ar - ar * 0.55, amountBoxY + amountBoxH, contentLeft, amountBoxY + amountBoxH - ar + ar * 0.55, contentLeft, amountBoxY + amountBoxH - ar),
      `${contentLeft.toFixed(2)} ${(amountBoxY + ar).toFixed(2)} l`,
      cornerArc(contentLeft, amountBoxY + ar - ar * 0.55, contentLeft + ar - ar * 0.55, amountBoxY, contentLeft + ar, amountBoxY),
      'h',
      'f',
    ].join('\n'),
  )
  drawText(commands, invoiceDirectionLabel(invoice), contentLeft + 12, amountBoxY + amountBoxH - 18, 'F1', 8, muted)
  drawText(
    commands,
    `${credit ? '+' : '−'}B  ${formatInvoiceBu(invoice.amountBu)}`,
    contentLeft + 12,
    amountBoxY + amountBoxH - 42,
    'F2',
    24,
    amountColor,
  )
  drawText(
    commands,
    `${credit ? '+' : '−'}N${formatInvoiceNaira(invoice.amountNaira)}`,
    contentLeft + 12,
    amountBoxY + 14,
    'F1',
    10,
    amountNairaColor,
  )

  // Meta rows
  y = amountBoxY - 24
  const valueMax = contentWidth * 0.58
  for (const [label, value] of rows) {
    if (y < mainBottom + 28) break
    const valueLines = wrapWords(value, 9, valueMax, true)
    drawText(commands, label, contentLeft, y, 'F1', 9, muted)
    valueLines.forEach((lineText, index) => {
      drawTextRight(commands, lineText, contentRight, y - index * 11, 'F2', 9, white)
    })
    const blockH = Math.max(16, valueLines.length * 11 + 6)
    const ruleY = y - blockH + 6
    commands.push('0.55 w')
    commands.push(`${line} RG`)
    commands.push(`${contentLeft.toFixed(2)} ${ruleY.toFixed(2)} m ${contentRight.toFixed(2)} ${ruleY.toFixed(2)} l S`)
    y -= blockH + 4
  }

  // Perforation between notches
  drawDashedLine(commands, notchRadius + 8, W - notchRadius - 8, notchCenterY, rgb('#7ea0d4'))

  // Seasonal greeting stub
  const stubTop = notchCenterY - notchRadius - 6
  const panelX = 26
  const panelW = W - 52
  const panelY = 16
  const panelH = stubTop - 14
  commands.push(`${rgb(season.panelTo)} rg`)
  commands.push(`${panelX.toFixed(2)} ${panelY.toFixed(2)} ${panelW.toFixed(2)} ${panelH.toFixed(2)} re f`)
  commands.push(`${rgb(season.panelFrom)} rg`)
  commands.push(
    `${panelX.toFixed(2)} ${(panelY + panelH * 0.42).toFixed(2)} ${panelW.toFixed(2)} ${(panelH * 0.58).toFixed(2)} re f`,
  )

  if (hasArt && jpegSize) {
    // Cover art behind greeting copy
    const imgW = panelW
    const imgH = panelH * 0.58
    const imgX = panelX
    const imgY = panelY + panelH - imgH
    commands.push('q')
    commands.push(`${imgW.toFixed(2)} 0 0 ${imgH.toFixed(2)} ${imgX.toFixed(2)} ${imgY.toFixed(2)} cm`)
    commands.push('/Im1 Do')
    commands.push('Q')
    // Readable overlay so greeting text stays crisp on the art
    commands.push(`${navyDeep} rg`)
    commands.push(`${panelX.toFixed(2)} ${panelY.toFixed(2)} ${(panelW * 0.72).toFixed(2)} ${panelH.toFixed(2)} re f`)
  }

  drawText(commands, season.eyebrow.toUpperCase().slice(0, 28), panelX + 10, panelY + panelH - 14, 'F2', 6.5, cyanSoft)
  drawText(commands, season.headline.slice(0, 28), panelX + 10, panelY + panelH - 30, 'F2', 12, white)
  drawText(commands, season.greeting.slice(0, 36), panelX + 10, panelY + panelH - 44, 'F1', 8, muted)

  // Marketing slogan chip
  const chipY = panelY + 10
  const chipH = 28
  commands.push(`${white} rg`)
  commands.push(`${(panelX + 8).toFixed(2)} ${chipY.toFixed(2)} ${(panelW - 16).toFixed(2)} ${chipH.toFixed(2)} re f`)
  drawText(commands, 'BUCKS', panelX + 14, chipY + 16, 'F2', 6.5, cyan)
  drawText(commands, slogan.slice(0, 34), panelX + 14, chipY + 6, 'F2', 8, navy)
  drawTextCentered(commands, invoice.number, W / 2, panelY + 2, 'F1', 6.5, muted)

  const stream = commands.join('\n')
  const imageObjId = 7
  const pageResources = hasArt
    ? `/Font << /F1 5 0 R /F2 6 0 R >> /XObject << /Im1 ${imageObjId} 0 R >>`
    : `/Font << /F1 5 0 R /F2 6 0 R >>`

  const parts: Uint8Array[] = []
  const offsets: number[] = [0]
  let cursor = 0
  const pushPart = (part: Uint8Array) => {
    parts.push(part)
    cursor += part.length
  }
  const pushObject = (content: Uint8Array) => {
    offsets.push(cursor)
    pushPart(content)
  }

  pushPart(ascii('%PDF-1.4\n'))
  pushObject(ascii('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n'))
  pushObject(ascii('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n'))
  pushObject(
    ascii(
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << ${pageResources} >> >> endobj\n`,
    ),
  )
  pushObject(ascii(`4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream\nendobj\n`))
  pushObject(ascii('5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n'))
  pushObject(ascii('6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n'))

  if (hasArt && artJpeg && jpegSize) {
    offsets.push(cursor)
    pushPart(
      ascii(
        `${imageObjId} 0 obj << /Type /XObject /Subtype /Image /Width ${jpegSize.width} /Height ${jpegSize.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${artJpeg.length} >> stream\n`,
      ),
    )
    pushPart(artJpeg)
    pushPart(ascii('\nendstream\nendobj\n'))
  }

  const xrefAt = cursor
  const objectCount = offsets.length
  let xref = `xref\n0 ${objectCount}\n0000000000 65535 f \n`
  for (let index = 1; index < offsets.length; index += 1) {
    xref += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`
  }
  pushPart(ascii(xref))
  pushPart(ascii(`trailer << /Size ${objectCount} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`))
  return concatBytes(parts)
}

async function fetchSeasonArtJpeg(season: SeasonalGreeting): Promise<Uint8Array | null> {
  if (typeof fetch !== 'function') return null
  if (!/\.jpe?g$/i.test(season.art)) return null
  try {
    const response = await fetch(season.art)
    if (!response.ok) return null
    const buffer = await response.arrayBuffer()
    const bytes = new Uint8Array(buffer)
    return readJpegSize(bytes) ? bytes : null
  } catch {
    return null
  }
}

export async function invoicePdfBlob(invoice: BuInvoice, seasonOverride?: SeasonalGreeting) {
  const season = seasonOverride ?? getActiveSeasonalGreeting()
  const artJpeg = await fetchSeasonArtJpeg(season)
  const bytes = buildInvoicePdf(invoice, { season, artJpeg })
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return new Blob([buffer], { type: 'application/pdf' })
}

export const sampleVoucherInvoice: BuInvoice = {
  number: 'BU-5C70C0A042',
  issuedAt: '2026-12-01T13:13:00',
  kind: 'bank',
  fromName: 'Stephen Iwewezinem',
  toName: 'STEPHEN IWEWEZINEM · OPay',
  toId: '8131074911',
  amountBu: 100,
  amountNaira: 100,
  status: 'Sending to bank',
  direction: 'debit',
}
