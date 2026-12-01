import { toJpeg } from 'html-to-image'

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

function dataUrlToBytes(dataUrl: string) {
  const base64 = dataUrl.split(',')[1] || ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(reader.error || new Error('Failed to read image'))
    reader.readAsDataURL(blob)
  })
}

async function waitForImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll('img'))
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve()
            return
          }
          const done = () => resolve()
          img.addEventListener('load', done, { once: true })
          img.addEventListener('error', done, { once: true })
          window.setTimeout(done, 2500)
        }),
    ),
  )
}

/** Embed season art as data URLs so html-to-image keeps them in the PDF snapshot. */
async function inlineImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll('img'))
  await Promise.all(
    images.map(async (img) => {
      const src = img.currentSrc || img.getAttribute('src') || ''
      if (!src || src.startsWith('data:')) return
      try {
        const absolute = new URL(src, window.location.href).href
        const response = await fetch(absolute, { credentials: 'same-origin', cache: 'force-cache' })
        if (!response.ok) return
        const dataUrl = await blobToDataUrl(await response.blob())
        if (!dataUrl.startsWith('data:')) return
        img.setAttribute('src', dataUrl)
        img.removeAttribute('srcset')
        // Force decode so the snapshot has pixels, not an empty frame.
        if (typeof img.decode === 'function') {
          try {
            await img.decode()
          } catch {
            /* ignore decode errors */
          }
        }
      } catch {
        /* keep original src */
      }
    }),
  )
}

/**
 * html-to-image often drops <img> pixels under CSS mask + drop-shadow.
 * Capture-only: move the shadow off the masked node, and paint season art
 * as a CSS background so it survives the snapshot. Restored afterward.
 */
function prepareCaptureSurface(root: HTMLElement): () => void {
  const restores: Array<() => void> = []

  root.querySelectorAll<HTMLElement>('*').forEach((el) => {
    const filter = el.style.filter
    if (!filter || !/drop-shadow/i.test(filter)) return
    const masked = Boolean(el.style.maskImage || el.style.webkitMaskImage)
    const parent = el.parentElement
    if (masked && parent) {
      const prevParentFilter = parent.style.filter
      parent.style.filter = filter
      el.style.filter = 'none'
      restores.push(() => {
        el.style.filter = filter
        parent.style.filter = prevParentFilter
      })
      return
    }
    el.style.filter = 'none'
    restores.push(() => {
      el.style.filter = filter
    })
  })

  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || img.currentSrc || ''
    if (!src) return
    const cs = getComputedStyle(img)
    const standIn = document.createElement('div')
    standIn.setAttribute('data-capture-art', '1')
    standIn.className = img.className
    standIn.style.position = cs.position === 'static' ? 'absolute' : cs.position
    standIn.style.inset = '0'
    standIn.style.width = '100%'
    standIn.style.height = '100%'
    standIn.style.borderRadius = cs.borderRadius
    standIn.style.opacity = cs.opacity
    standIn.style.pointerEvents = 'none'
    standIn.style.zIndex = cs.zIndex === 'auto' ? '0' : cs.zIndex
    standIn.style.backgroundImage = `url("${src}")`
    standIn.style.backgroundSize = 'cover'
    standIn.style.backgroundPosition = 'center'
    standIn.style.backgroundRepeat = 'no-repeat'
    img.replaceWith(standIn)
    restores.push(() => {
      standIn.replaceWith(img)
    })
  })

  return () => {
    for (let i = restores.length - 1; i >= 0; i -= 1) restores[i]()
  }
}

const CAPTURE_PIXEL_RATIO = 2

/** Snapshot the live voucher DOM so the PDF matches the preview exactly. */
export async function captureVoucherJpeg(
  element: HTMLElement,
  backgroundColor = '#eef3fb',
): Promise<{ jpeg: Uint8Array; width: number; height: number; cssWidth: number; cssHeight: number }> {
  await waitForImages(element)
  await inlineImages(element)
  await waitForImages(element)
  const restoreCapture = prepareCaptureSurface(element)
  try {
    // Let layout/fonts settle one frame after art promotion.
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

    const rect = element.getBoundingClientRect()
    const targetWidth = Math.ceil(Math.max(rect.width, element.scrollWidth, 320))

    const dataUrl = await toJpeg(element, {
      quality: 0.97,
      pixelRatio: CAPTURE_PIXEL_RATIO,
      backgroundColor,
      // Images are already inlined as data URLs — cache-busting would break them.
      cacheBust: false,
      skipFonts: false,
      width: targetWidth,
      style: {
        width: `${targetWidth}px`,
        maxWidth: `${targetWidth}px`,
        transform: 'none',
        margin: '0',
      },
    })

    const jpeg = dataUrlToBytes(dataUrl)
    const size = readJpegSize(jpeg)
    if (!size) throw new Error('Failed to encode voucher image')

    // Prefer JPEG pixel geometry so PDF page never crops the capture.
    const cssWidth = size.width / CAPTURE_PIXEL_RATIO
    const cssHeight = size.height / CAPTURE_PIXEL_RATIO

    return {
      jpeg,
      width: size.width,
      height: size.height,
      cssWidth,
      cssHeight,
    }
  } finally {
    restoreCapture()
  }
}

/** One-page PDF: light wash + full-bleed captured voucher (preview-identical). */
export function buildCapturedVoucherPdf(input: {
  jpeg: Uint8Array
  width: number
  height: number
  cssWidth: number
  cssHeight: number
  wash?: string
}): Uint8Array {
  const washHex = (input.wash || '#eef3fb').replace('#', '')
  const wr = Number.parseInt(washHex.slice(0, 2), 16) / 255
  const wg = Number.parseInt(washHex.slice(2, 4), 16) / 255
  const wb = Number.parseInt(washHex.slice(4, 6), 16) / 255

  // Page size from capture aspect ratio (points ≈ CSS px).
  const pad = 20
  const imgW = input.cssWidth
  const imgH = input.cssHeight
  const pageW = imgW + pad * 2
  const pageH = imgH + pad * 2
  const imgX = pad
  // PDF y grows upward — pin the card under the top padding.
  const imgY = pageH - pad - imgH

  const stream = [
    `${wr.toFixed(4)} ${wg.toFixed(4)} ${wb.toFixed(4)} rg`,
    `0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)} re f`,
    'q',
    `${imgW.toFixed(2)} 0 0 ${imgH.toFixed(2)} ${imgX.toFixed(2)} ${imgY.toFixed(2)} cm`,
    '/Im1 Do',
    'Q',
  ].join('\n')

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
      `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >> endobj\n`,
    ),
  )
  pushObject(ascii(`4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream\nendobj\n`))
  offsets.push(cursor)
  pushPart(
    ascii(
      `5 0 obj << /Type /XObject /Subtype /Image /Width ${input.width} /Height ${input.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${input.jpeg.length} >> stream\n`,
    ),
  )
  pushPart(input.jpeg)
  pushPart(ascii('\nendstream\nendobj\n'))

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

export function capturedVoucherPdfBlob(bytes: Uint8Array) {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return new Blob([buffer], { type: 'application/pdf' })
}
