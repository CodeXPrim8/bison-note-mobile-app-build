import { NextResponse } from 'next/server'

export const runtime = 'edge'

function parsePoint(raw: string | null) {
  if (!raw) return null
  const [a, b] = raw.split(',').map((n) => Number(n.trim()))
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  if (a === 0 && b === 0) return null
  return { lat: a, lng: b }
}

type OsrmStep = {
  distance?: number
  duration?: number
  name?: string
  mode?: string
  maneuver?: {
    type?: string
    modifier?: string
    location?: [number, number]
    bearing_after?: number
  }
}

/** Server-side OSRM driving route with turn-by-turn steps. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = parsePoint(url.searchParams.get('origin'))
  const destination = parsePoint(url.searchParams.get('destination'))
  if (!origin || !destination) {
    return NextResponse.json({ error: 'origin and destination required as lat,lng' }, { status: 400 })
  }

  try {
    const osrm =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
      `?overview=full&geometries=geojson&steps=true&annotations=false`
    const res = await fetch(osrm, { next: { revalidate: 300 } })
    if (!res.ok) {
      return NextResponse.json({ points: null }, { status: 502 })
    }
    const json = (await res.json()) as {
      code?: string
      routes?: Array<{
        distance?: number
        duration?: number
        geometry?: { coordinates?: Array<[number, number]> }
        legs?: Array<{ steps?: OsrmStep[] }>
      }>
    }
    if (json.code && json.code !== 'Ok') {
      return NextResponse.json({ points: null, code: json.code })
    }
    const route = json.routes?.[0]
    const coords = route?.geometry?.coordinates
    if (!Array.isArray(coords) || !coords.length) {
      return NextResponse.json({ points: null })
    }

    const steps =
      route?.legs?.flatMap((leg) => leg.steps || []).map((step) => {
        const [lng, lat] = step.maneuver?.location || [0, 0]
        return {
          distance: step.distance ?? 0,
          duration: step.duration ?? 0,
          name: step.name || '',
          type: step.maneuver?.type || 'turn',
          modifier: step.maneuver?.modifier || '',
          bearing: step.maneuver?.bearing_after ?? null,
          location: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
        }
      }) ?? []

    return NextResponse.json({
      points: coords.map(([lng, lat]) => ({ lat, lng })),
      distance: route?.distance ?? null,
      duration: route?.duration ?? null,
      steps,
    })
  } catch {
    return NextResponse.json({ points: null }, { status: 502 })
  }
}
