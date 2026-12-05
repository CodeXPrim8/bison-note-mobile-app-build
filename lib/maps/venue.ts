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

export type RouteStep = {
  distance: number
  duration: number
  name: string
  type: string
  modifier: string
  bearing: number | null
  location: GeoPoint | null
}

export type RouteInfo = {
  points: GeoPoint[]
  distanceMeters: number | null
  durationSeconds: number | null
  steps: RouteStep[]
}

/** Parse a lat/lng; treat null/''/NaN as missing. */
export function parseCoord(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return null
  return n
}

/**
 * Empty coords are often stored as 0 (or Number(null) → 0), which drops a pin
 * in the Gulf of Guinea. Treat bare 0 as missing for this product.
 */
export function parseGeoPoint(latValue: unknown, lngValue: unknown): GeoPoint | null {
  const lat = parseCoord(latValue)
  const lng = parseCoord(lngValue)
  if (lat == null || lng == null) return null
  if (lat === 0 || lng === 0) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return { lat, lng }
}

/** Nigeria-focused plausibility (venues should be on land here). */
export function isPlausibleVenuePoint(point: GeoPoint): boolean {
  if (point.lat < 4 || point.lat > 14) return false
  if (point.lng < 2 || point.lng > 15) return false
  return true
}

function maybeUnswap(point: GeoPoint): GeoPoint {
  if (isPlausibleVenuePoint(point)) return point
  const swapped = { lat: point.lng, lng: point.lat }
  if (isPlausibleVenuePoint(swapped)) return swapped
  return point
}

export function venueLabel(event?: VenueCoords | null) {
  const label = eventVenueLabel(event)
  if (label) return label
  return String(event?.location || '').trim()
}

export function venueDestination(event?: VenueCoords | null) {
  const point = parseStoredVenuePoint(event)
  if (point) return `${point.lat},${point.lng}`
  return venueLabel(event)
}

/** @deprecated use venueDestination */
export function venueQuery(event?: VenueCoords | null) {
  return venueDestination(event)
}

export function canShowVenueDirections(event?: VenueCoords | null) {
  return Boolean(venueDestination(event))
}

export function parseStoredVenuePoint(event?: VenueCoords | null): GeoPoint | null {
  const raw = parseGeoPoint(event?.venue_lat, event?.venue_lng)
  if (!raw) return null
  const fixed = maybeUnswap(raw)
  return isPlausibleVenuePoint(fixed) ? fixed : null
}

export async function resolveVenuePoint(event?: VenueCoords | null): Promise<GeoPoint | null> {
  const direct = parseStoredVenuePoint(event)
  if (direct) return direct

  const query = venueLabel(event)
  if (!query) return null
  try {
    const res = await fetch(`/api/maps/geocode?q=${encodeURIComponent(query)}`)
    if (!res.ok) return null
    const json = (await res.json()) as { point?: GeoPoint | null }
    const point = parseGeoPoint(json.point?.lat, json.point?.lng)
    if (!point) return null
    const fixed = maybeUnswap(point)
    return isPlausibleVenuePoint(fixed) ? fixed : null
  } catch {
    return null
  }
}

export async function fetchDrivingRoute(
  origin: GeoPoint,
  destination: GeoPoint,
): Promise<RouteInfo | null> {
  try {
    const qs = new URLSearchParams({
      origin: `${origin.lat},${origin.lng}`,
      destination: `${destination.lat},${destination.lng}`,
    })
    const res = await fetch(`/api/maps/route?${qs.toString()}`)
    if (!res.ok) return null
    const json = (await res.json()) as {
      points?: GeoPoint[] | null
      distance?: number | null
      duration?: number | null
      steps?: Array<{
        distance?: number
        duration?: number
        name?: string
        type?: string
        modifier?: string
        bearing?: number | null
        location?: GeoPoint | null
      }>
    }
    if (!Array.isArray(json.points) || json.points.length < 2) return null
    const points = json.points
      .map((p) => parseGeoPoint(p.lat, p.lng))
      .filter((p): p is GeoPoint => Boolean(p))
    if (points.length < 2) return null

    const steps: RouteStep[] = Array.isArray(json.steps)
      ? json.steps.map((s) => ({
          distance: Number(s.distance) || 0,
          duration: Number(s.duration) || 0,
          name: String(s.name || ''),
          type: String(s.type || 'turn'),
          modifier: String(s.modifier || ''),
          bearing: typeof s.bearing === 'number' ? s.bearing : null,
          location: s.location ? parseGeoPoint(s.location.lat, s.location.lng) : null,
        }))
      : []

    return {
      points,
      distanceMeters: typeof json.distance === 'number' ? json.distance : null,
      durationSeconds: typeof json.duration === 'number' ? json.duration : null,
      steps,
    }
  } catch {
    return null
  }
}

export function formatDriveDistance(meters: number | null | undefined) {
  if (meters == null || !Number.isFinite(meters)) return null
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`
}

export function formatDriveDuration(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds)) return null
  const mins = Math.max(1, Math.round(seconds / 60))
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h} hr ${m} min` : `${h} hr`
}

export function formatEtaClock(secondsRemaining: number | null | undefined) {
  if (secondsRemaining == null || !Number.isFinite(secondsRemaining)) return null
  const eta = new Date(Date.now() + secondsRemaining * 1000)
  return eta.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function haversineMeters(a: GeoPoint, b: GeoPoint) {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function bearingDegrees(from: GeoPoint, to: GeoPoint) {
  const toRad = (d: number) => (d * Math.PI) / 180
  const toDeg = (r: number) => (r * 180) / Math.PI
  const φ1 = toRad(from.lat)
  const φ2 = toRad(to.lat)
  const Δλ = toRad(to.lng - from.lng)
  const y = Math.sin(Δλ) * Math.cos(φ2)
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ)
  return (toDeg(Math.atan2(y, x)) + 360) % 360
}

/** Human instruction like Google Maps: "Turn right onto Balogun Street". */
export function stepInstruction(step: RouteStep | null | undefined) {
  if (!step) return 'Continue'
  const mod = step.modifier.replace(/_/g, ' ')
  const type = step.type
  const road = step.name?.trim()

  let action = 'Continue'
  if (type === 'depart') action = 'Head out'
  else if (type === 'arrive') action = 'Arrive'
  else if (type === 'roundabout' || type === 'rotary') action = `Enter roundabout${mod ? ` and take ${mod}` : ''}`
  else if (type === 'merge') action = `Merge${mod ? ` ${mod}` : ''}`
  else if (type === 'fork') action = `Keep ${mod || 'straight'} at the fork`
  else if (type === 'end of road') action = `At end of road, turn ${mod || 'left'}`
  else if (type === 'new name') action = 'Continue'
  else if (type === 'notification') action = 'Continue'
  else if (mod) action = `Turn ${mod}`
  else if (type === 'straight' || type === 'continue') action = 'Continue straight'
  else action = type.replace(/_/g, ' ')

  if (type === 'arrive') return road ? `Arrive at ${road}` : 'You have arrived'
  if (road && type !== 'depart') return `${action} onto ${road}`
  if (road && type === 'depart') return `${action} on ${road}`
  return action.charAt(0).toUpperCase() + action.slice(1)
}

/** Pick the next maneuver based on how close the user is to each step location. */
export function activeStepIndex(steps: RouteStep[], position: GeoPoint | null) {
  if (!steps.length) return 0
  if (!position) return 0
  let best = 0
  for (let i = 0; i < steps.length; i++) {
    const loc = steps[i]?.location
    if (!loc) continue
    const d = haversineMeters(position, loc)
    // Advance past steps we've essentially reached.
    if (d < 35 && i < steps.length - 1) best = i + 1
    else if (i >= best) break
  }
  // Also: if still far from current step, stay; if passed it, advance.
  for (let i = best; i < steps.length - 1; i++) {
    const loc = steps[i]?.location
    const next = steps[i + 1]?.location
    if (!loc || !next) continue
    const toHere = haversineMeters(position, loc)
    const toNext = haversineMeters(position, next)
    if (toNext + 20 < toHere) best = i + 1
    else break
  }
  return Math.min(best, steps.length - 1)
}

export function remainingFromStep(steps: RouteStep[], stepIndex: number) {
  const slice = steps.slice(Math.max(0, stepIndex))
  return {
    distanceMeters: slice.reduce((sum, s) => sum + (s.distance || 0), 0),
    durationSeconds: slice.reduce((sum, s) => sum + (s.duration || 0), 0),
  }
}

/** Prefer human venue address for Google Maps; fall back to coordinates. */
export function googleMapsDestination(event?: VenueCoords | null) {
  return venueLabel(event) || venueDestination(event) || null
}

/** Directions link that opens in the Google Maps app/site. */
export function googleMapsDirectionsUrl(origin: GeoPoint | null, event?: VenueCoords | null) {
  const destination = googleMapsDestination(event)
  if (!destination) return null
  const params = new URLSearchParams({ api: '1', destination })
  if (origin) params.set('origin', `${origin.lat},${origin.lng}`)
  params.set('travelmode', 'driving')
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

/** Open Google Maps to the venue (mobile hands off to the Maps app when installed). */
export function openVenueInGoogleMaps(event?: VenueCoords | null, origin: GeoPoint | null = null) {
  const url = googleMapsDirectionsUrl(origin, event)
  if (!url || typeof window === 'undefined') return false
  window.open(url, '_blank', 'noopener,noreferrer')
  return true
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
