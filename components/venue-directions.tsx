'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, LocateFixed } from 'lucide-react'
import { VenueMap } from '@/components/venue-map'
import {
  canShowVenueDirections,
  fetchDrivingRoute,
  googleMapsRouteEmbedUrl,
  resolveVenuePoint,
  venueLabel,
  type GeoPoint,
  type VenueCoords,
} from '@/lib/maps/venue'

type LocState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; point: GeoPoint }
  | { status: 'denied' | 'error'; message: string }

/**
 * Full-screen Google Maps inside the Bucks mobile shell (max-w-md).
 * Stays in-app — does not open the Google Maps app or an external browser.
 */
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
  const [dest, setDest] = useState<GeoPoint | null>(() => {
    const lat = Number(event?.venue_lat)
    const lng = Number(event?.venue_lng)
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
  })
  const [route, setRoute] = useState<GeoPoint[] | null>(null)

  const venue = venueLabel(event)
  const title = String(event?.title || '').trim() || 'Event'
  const ready = canShowVenueDirections(event)
  const origin = loc.status === 'ready' ? loc.point : null
  const embed = useMemo(() => googleMapsRouteEmbedUrl(origin, event), [origin, event])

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
            message: 'Allow location so the map can start from where you are.',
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
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const point = await resolveVenuePoint(event)
      if (!cancelled) setDest(point)
    })()
    return () => {
      cancelled = true
    }
  }, [event])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (embed || !origin || !dest) {
        setRoute(null)
        return
      }
      const path = await fetchDrivingRoute(origin, dest)
      if (!cancelled) setRoute(path)
    })()
    return () => {
      cancelled = true
    }
  }, [embed, origin, dest])

  return (
    <div className="fixed inset-0 z-[80] flex justify-center bg-black/40">
      <div className="relative flex h-dvh w-full max-w-md flex-col overflow-hidden bg-[#e8eaed]">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-white px-2 py-2 shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="bu-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-neutral-800"
                aria-label="Back"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            ) : null}
            <div className="min-w-0 flex-1 pr-3">
              <p className="truncate text-sm font-semibold text-neutral-900">{title}</p>
              <p className="truncate text-[11px] text-neutral-500">{venue || 'Event venue'}</p>
            </div>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          {!ready ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-neutral-600">
              Venue location is not available for this event yet.
            </div>
          ) : embed ? (
            <iframe
              key={embed}
              title="Google Maps directions"
              src={embed}
              className="absolute inset-0 h-full w-full border-0"
              loading="eager"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="geolocation; fullscreen"
              allowFullScreen
            />
          ) : (
            <div className="absolute inset-0">
              <VenueMap origin={origin} destination={dest} route={route} className="h-full w-full" />
            </div>
          )}

          {loc.status === 'loading' ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-24 z-10 flex justify-center px-4">
              <span className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-neutral-700 shadow">
                Finding your location…
              </span>
            </div>
          ) : null}

          {(loc.status === 'denied' || loc.status === 'error') && (
            <div className="absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 px-4 pb-3">
              <button
                type="button"
                onClick={requestLocation}
                className="bu-press flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-3 text-sm font-semibold text-neutral-900 shadow-[0_2px_12px_rgba(0,0,0,0.22)]"
              >
                <LocateFixed className="h-4 w-4" />
                Use my location
              </button>
              <p className="mt-2 text-center text-[11px] text-neutral-600">{loc.message}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}