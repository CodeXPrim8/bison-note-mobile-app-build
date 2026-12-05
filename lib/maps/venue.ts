import { eventVenueLabel } from '@/lib/events/event-details'

export type VenueCoords = {
  title?: string | null
  venue_name?: string | null
  venue_address?: string | null
  venue_lat?: number | null
  venue_lng?: number | null
  location?: string | null
}

export type GeoPoint = { lat: number; lng: number }

function hasCoords(event?: VenueCoords | null) {
  const lat = Number(event?.venue_lat)
  const lng = Number(event?.venue_lng)
  return Number.isFinite(lat) && Number.isFinite(lng)
}

export function venueLabel(event?: VenueCoords | null) {
  const label = eventVenueLabel(event)
  if (label) return label
  return String(event?.location || '').trim()
}

export function venueDestination(event?: VenueCoords | null) {
  if (hasCoords(event)) {
    return `${Number(event!.venue_lat)},${Number(event!.venue_lng)}`
  }
  return venueLabel(event)
}

/** @deprecated use venueDestination */
export function venueQuery(event?: VenueCoords | null) {
  return venueDestination(event)
}

export function canShowVenueDirections(event?: VenueCoords | null) {
  return Boolean(venueDestination(event))
}

export async function resolveVenuePoint(event?: VenueCoords | null): Promise<GeoPoint | null> {
  if (hasCoords(event)) {
    return { lat: Number(event!.venue_lat), lng: Number(event!.venue_lng) }
  }
  const query = venueLabel(event)
  if (!query) return null
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return null
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>
    const lat = Number(rows[0]?.lat)
    const lng = Number(rows[0]?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    return { lat, lng }
  } catch {
    return null
  }
}

export async function fetchDrivingRoute(origin: GeoPoint, destination: GeoPoint): Promise<GeoPoint[] | null> {
  try {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${origin.lng},${origin.lat};${destination.lng},${destination.lat}` +
      `?overview=full&geometries=geojson`
    const res = await fetch(url)
    if (!res.ok) return null
    const json = (await res.json()) as {
      routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>
    }
    const coords = json.routes?.[0]?.geometry?.coordinates
    if (!Array.isArray(coords) || !coords.length) return null
    return coords.map(([lng, lat]) => ({ lat, lng }))
  } catch {
    return null
  }
}

/** Optional external handoff (not used for the in-app map). */
export function googleMapsDirectionsUrl(origin: GeoPoint | null, event?: VenueCoords | null) {
  const destination = venueDestination(event)
  if (!destination) return null
  const params = new URLSearchParams({ api: '1', destination })
  if (origin) params.set('origin', `${origin.lat},${origin.lng}`)
  params.set('travelmode', 'driving')
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

export function googleMapsEmbedUrl(event?: VenueCoords | null) {
  const q = venueDestination(event)
  if (!q) return null
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&output=embed`
}

export function googleMapsRouteEmbedUrl(origin: GeoPoint | null, event?: VenueCoords | null) {
  const destination = venueDestination(event)
  if (!destination) return null
  if (!origin) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(destination)}&z=15&output=embed`
  }
  const saddr = `${origin.lat},${origin.lng}`
  return `https://maps.google.com/maps?saddr=${encodeURIComponent(saddr)}&daddr=${encodeURIComponent(destination)}&dirflg=d&output=embed`
}
