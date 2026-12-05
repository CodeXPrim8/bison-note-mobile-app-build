'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, LocateFixed, MapPinned } from 'lucide-react'
import { VenueMap } from '@/components/venue-map'
import {
  canShowVenueDirections,
  fetchDrivingRoute,
  resolveVenuePoint,
  venueLabel,
  type GeoPoint,
  type VenueCoords,
} from '@/lib/maps/venue'

type LocState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; point: GeoPoint }
  | { status: 'denied' | 'error'; message: string }

export default function VenueDirections({
  event,
  onBack,
  initialOrigin = null,
}: {
  event?: VenueCoords | null
  onBack?: () => void
  initialOrigin?: GeoPoint | null
}) {
  const [loc, setLoc] = useState<LocState>(() =>
    initialOrigin ? { status: 'ready', point: initialOrigin } : { status: 'loading' },
  )
  const [destination, setDestination] = useState<GeoPoint | null>(() => {
    const lat = Number(event?.venue_lat)
    const lng = Number(event?.venue_lng)
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
  })
  const [route, setRoute] = useState<GeoPoint[] | null>(null)
  const [destError, setDestError] = useState<string | null>(null)
  const [routing, setRouting] = useState(false)

  const venue = venueLabel(event)
  const title = String(event?.title || '').trim() || 'Event'
  const ready = canShowVenueDirections(event)
  const origin = loc.status === 'ready' ? loc.point : null

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (initialOrigin) {
        setLoc({ status: 'ready', point: initialOrigin })
        return
      }
      setLoc({ status: 'error', message: 'Location is not available on this device.' })
      return
    }
    if (!initialOrigin) setLoc({ status: 'loading' })
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLoc({
          status: 'ready',
          point: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        })
      },
      (err) => {
        if (initialOrigin) {
          setLoc({ status: 'ready', point: initialOrigin })
          return
        }
        if (err.code === err.PERMISSION_DENIED) {
          setLoc({
            status: 'denied',
            message: 'Allow location access so we can show the route from where you are.',
          })
          return
        }
        setLoc({
          status: 'error',
          message: err.message || 'Could not read your current location.',
        })
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    )
  }, [initialOrigin])

  useEffect(() => {
    requestLocation()
  }, [requestLocation])

  useEffect(() => {
    let cancelled = false
    async function loadDestination() {
      if (!ready) {
        setDestError('Venue location is not available for this event yet.')
        return
      }
      setDestError(null)
      const point = await resolveVenuePoint(event)
      if (cancelled) return
      if (!point) {
        setDestError('Could not find this venue on the map.')
        setDestination(null)
        return
      }
      setDestination(point)
    }
    void loadDestination()
    return () => {
      cancelled = true
    }
  }, [event, ready])

  useEffect(() => {
    let cancelled = false
    async function loadRoute() {
      if (!origin || !destination) {
        setRoute(null)
        return
      }
      setRouting(true)
      const points = await fetchDrivingRoute(origin, destination)
      if (cancelled) return
      setRoute(points)
      setRouting(false)
    }
    void loadRoute()
    return () => {
      cancelled = true
    }
  }, [origin, destination])

  return (
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col bg-transparent pb-24 text-neutral-950">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="bu-press flex h-10 w-10 items-center justify-center rounded-full bu-glass-soft"
            aria-label="Back"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold">Direction</h1>
          <p className="truncate text-xs text-neutral-500">{title}</p>
        </div>
      </div>

      <div className="mx-4 overflow-hidden rounded-[24px] border border-white/70 bg-white shadow-[0_12px_32px_rgba(7,16,31,0.12)]">
        <div className="relative h-[min(58dvh,420px)] bg-neutral-100">
          {destination || origin ? (
            <VenueMap
              origin={origin}
              destination={destination}
              route={route}
              className="h-full w-full"
            />
          ) : (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-neutral-500">
              {destError || 'Preparing map…'}
            </div>
          )}
          {loc.status === 'loading' || routing ? (
            <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-white/95 to-transparent px-4 py-3 text-center text-xs font-semibold text-neutral-600">
              {loc.status === 'loading' ? 'Finding your location…' : 'Drawing route…'}
            </div>
          ) : null}
        </div>

        <div className="space-y-3 p-4">
          <div className="grid gap-2">
            <div className="rounded-2xl bg-neutral-50 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
                <LocateFixed className="h-3 w-3" />
                From
              </p>
              <p className="mt-0.5 text-sm font-medium leading-snug text-neutral-800">
                {loc.status === 'ready'
                  ? 'Your current location'
                  : loc.status === 'loading'
                    ? 'Locating you…'
                    : loc.status === 'denied' || loc.status === 'error'
                      ? loc.message
                      : 'Waiting for location'}
              </p>
            </div>
            <div className="rounded-2xl bg-neutral-50 px-3 py-2.5">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
                <MapPinned className="h-3 w-3" />
                To
              </p>
              <p className="mt-0.5 text-sm font-medium leading-snug text-neutral-800">
                {venue || 'Event venue'}
              </p>
            </div>
          </div>

          {loc.status === 'denied' || loc.status === 'error' ? (
            <button
              type="button"
              onClick={requestLocation}
              className="bu-press flex w-full items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-sm font-semibold text-neutral-900"
            >
              <LocateFixed className="h-4 w-4" />
              Use my location
            </button>
          ) : null}

          {destError ? <p className="text-center text-xs text-red-600">{destError}</p> : null}
        </div>
      </div>
    </div>
  )
}
