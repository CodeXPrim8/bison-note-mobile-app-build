import { NextResponse } from 'next/server'

export const runtime = 'edge'

/** Server-side Nominatim lookup (avoids browser CORS / User-Agent blocks). */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get('q')?.trim()
  if (!q) {
    return NextResponse.json({ error: 'Missing q' }, { status: 400 })
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BucksMobileApp/1.0 (venue-directions)',
      },
      next: { revalidate: 86400 },
    })
    if (!res.ok) {
      return NextResponse.json({ error: 'Geocode failed' }, { status: 502 })
    }
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>
    const lat = Number(rows[0]?.lat)
    const lng = Number(rows[0]?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      return NextResponse.json({ point: null })
    }
    return NextResponse.json({
      point: { lat, lng },
      label: rows[0]?.display_name ?? null,
    })
  } catch {
    return NextResponse.json({ error: 'Geocode failed' }, { status: 502 })
  }
}
