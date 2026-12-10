import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { publicShareOrigin } from '@/lib/brand'
import { getAppUrl } from '@/lib/env'

export const BUCKS_LOGO_CID = 'bucks-logo'

export type BucksLogoAttachment = {
  filename: string
  content: Buffer
  contentType: string
  contentId: string
}

let cached: Buffer | null | undefined

async function readLocalLogo() {
  const candidates = [
    path.join(process.cwd(), 'public', 'apple-icon.png'),
    path.join(process.cwd(), 'public', 'icon-192.png'),
  ]
  for (const file of candidates) {
    try {
      const content = await readFile(file)
      if (content.length > 0) return content
    } catch {
      // Try the next local logo path.
    }
  }
  return null
}

async function fetchLogo(url: string) {
  try {
    const res = await fetch(url, { cache: 'force-cache' })
    if (!res.ok) return null
    const content = Buffer.from(await res.arrayBuffer())
    return content.length > 0 ? content : null
  } catch {
    return null
  }
}

async function loadBucksLogo() {
  const local = await readLocalLogo()
  if (local) return local
  const remote =
    (await fetchLogo(`${getAppUrl().replace(/\/$/, '')}/apple-icon.png`)) ||
    (await fetchLogo(`${publicShareOrigin()}/apple-icon.png`))
  return remote
}

export async function bucksLogoAttachment(): Promise<BucksLogoAttachment | null> {
  if (cached === undefined) cached = await loadBucksLogo()
  if (!cached) return null
  return {
    filename: 'bucks-logo.png',
    content: cached,
    contentType: 'image/png',
    contentId: BUCKS_LOGO_CID,
  }
}

export function bucksLogoHtml(size = 64) {
  return `<img src="cid:${BUCKS_LOGO_CID}" width="${size}" height="${size}" alt="Bucks" style="display:block;width:${size}px;height:${size}px;border:0;border-radius:12px;margin:0" />`
}
