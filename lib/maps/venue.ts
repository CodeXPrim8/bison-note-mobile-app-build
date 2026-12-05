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

export function venueDestination(event?: VenueCoords | null) {
  if (hasCoords(event)) {
    return `${Number(event!.venue_lat)},${Number(event!.venue_lng)}`
  }
  const label = eventVenueLabel(event)
  if (label) return label
  return String(event?.location || '').trim()
}

/** @deprecated use venueDestination */
export function venueQuery(event?: VenueCoords | null) {
  return venueDestination(event)
}

/** Place pin embed (destination only). */
export function googleMapsEmbedUrl(event?: VenueCoords | null) {
  const q = venueDestination(event)
  if (!q) return null
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=16&output=embed`
}

/**
 * In-app route embed: origin (you) → destination (event).
 * Uses the classic Maps embed (no API key).
 */
export function googleMapsRouteEmbedUrl(origin: GeoPoint | null, event?: VenueCoords | null) {
  const destination = venueDestination(event)
  if (!destination) return null
  if (!origin) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(destination)}&z=15&output=embed`
  }
  const saddr = `${origin.lat},${origin.lng}`
  return `https://maps.google.com/maps?saddr=${encodeURIComponent(saddr)}&daddr=${encodeURIComponent(destination)}&dirflg=d&output=embed`
}

/** External Google Maps directions (optional handoff). */
export function googleMapsDirectionsUrl(origin: GeoPoint | null, event?: VenueCoords | null) {
  const destination = venueDestination(event)
  if (!destination) return null
  const params = new URLSearchParams({ api: '1', destination })
  if (origin) params.set('origin', `${origin.lat},${origin.lng}`)
  params.set('travelmode', 'driving')
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

export function canShowVenueDirections(event?: VenueCoords | null) {
  return Boolean(venueDestination(event))
}
