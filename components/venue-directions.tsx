'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  ChevronLeft,
  CornerDownLeft,
  CornerDownRight,
  CornerUpLeft,
  CornerUpRight,
  LocateFixed,
  Navigation,
  Undo2,
} from 'lucide-react'
import { VenueMap } from '@/components/venue-map'
import * as venueMaps from '@/lib/maps/venue'
import type { GeoPoint, RouteInfo, RouteStep, VenueCoords } from '@/lib/maps/venue'

const {
  activeStepIndex,
  bearingDegrees,
  canShowVenueDirections,
  fetchDrivingRoute,
  formatDriveDistance,
  formatDriveDuration,
  formatEtaClock,
  remainingFromStep,
  resolveVenuePoint,
  stepInstruction,
  venueLabel,
} = venueMaps

function storedVenuePoint(event?: VenueCoords | null): GeoPoint | null {
  if (typeof venueMaps.parseStoredVenuePoint === 'function') {
    return venueMaps.parseStoredVenuePoint(event)
  }
  return venueMaps.parseGeoPoint(event?.venue_lat, event?.venue_lng)
}

type LocState =
  | { status: 'idle' | 'loading' }
  | { status: 'ready'; point: GeoPoint }
  | { status: 'denied' | 'error'; message: string }

function pointsEqual(a: GeoPoint | null, b: GeoPoint | null) {
  if (!a || !b) return a === b
  return Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lng - b.lng) < 1e-5
}

function ManeuverIcon({ step, className }: { step?: RouteStep | null; className?: string }) {
  const mod = (step?.modifier || '').toLowerCase()
  const type = (step?.type || '').toLowerCase()
  const cls = className || 'h-10 w-10'
  if (type === 'arrive') return <Navigation className={cls} />
  if (mod.includes('sharp right') || mod === 'right') return <CornerUpRight className={cls} />
  if (mod.includes('sharp left') || mod === 'left') return <CornerUpLeft className={cls} />
  if (mod.includes('slight right')) return <CornerDownRight className={cls} />
  if (mod.includes('slight left')) return <CornerDownLeft className={cls} />
  if (mod.includes('uturn') || mod.includes('u-turn')) return <Undo2 className={cls} />
  return <ArrowUp className={cls} />
}

export default function VenueDirections({
  event,
  onBack,
  initialOrigin = null,
  withBottomNav = true,
}: {
  event?: VenueCoords | null
  onBack?: () => void
  initialOrigin?: GeoPoint | null
  withBottomNav?: boolean
}) {
  const [loc, setLoc] = useState<LocState>({ status: 'loading' })
  const [destination, setDestination] = useState<GeoPoint | null>(() => storedVenuePoint(event))
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null)
  const [destError, setDestError] = useState<string | null>(null)
  const [routing, setRouting] = useState(false)
  const [navigating, setNavigating] = useState(false)
  const [heading, setHeading] = useState<number | null>(null)
  const lastPointRef = useRef<GeoPoint | null>(null)

  const venue = venueLabel(event)
  const title = String(event?.title || '').trim() || 'Event'
  const ready = canShowVenueDirections(event)
  const origin = loc.status === 'ready' ? loc.point : null
  const distanceLabel = formatDriveDistance(routeInfo?.distanceMeters)
  const durationLabel = formatDriveDuration(routeInfo?.durationSeconds)
  const canStart = Boolean(origin && destination && routeInfo?.points?.length)

  const stepIdx = useMemo(
    () => activeStepIndex(routeInfo?.steps || [], origin),
    [routeInfo?.steps, origin],
  )
  const currentStep = routeInfo?.steps?.[stepIdx] ?? null
  const nextStep = routeInfo?.steps?.[stepIdx + 1] ?? null
  const remain = useMemo(
    () => remainingFromStep(routeInfo?.steps || [], stepIdx),
    [routeInfo?.steps, stepIdx],
  )
  const remainDistance = formatDriveDistance(
    navigating ? remain.distanceMeters : routeInfo?.distanceMeters,
  )
  const remainDuration = formatDriveDuration(
    navigating ? remain.durationSeconds : routeInfo?.durationSeconds,
  )
  const etaLabel = formatEtaClock(navigating ? remain.durationSeconds : routeInfo?.durationSeconds)
  const stepDistance = formatDriveDistance(currentStep?.distance ?? null)

  const applyPosition = useCallback((lat: number, lng: number, gpsHeading?: number | null) => {
    const point = { lat, lng }
    const prev = lastPointRef.current
    lastPointRef.current = point
    setLoc({ status: 'ready', point })
    if (typeof gpsHeading === 'number' && Number.isFinite(gpsHeading) && gpsHeading >= 0) {
      setHeading(gpsHeading)
    } else if (prev && (Math.abs(prev.lat - lat) > 1e-6 || Math.abs(prev.lng - lng) > 1e-6)) {
      setHeading(bearingDegrees(prev, point))
    }
  }, [])

  const requestLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (initialOrigin) {
        setLoc({ status: 'ready', point: initialOrigin })
        lastPointRef.current = initialOrigin
        return
      }
      setLoc({ status: 'error', message: 'Location is not available on this device.' })
      return
    }
    setLoc((prev) => (prev.status === 'ready' ? prev : { status: 'loading' }))
    navigator.geolocation.getCurrentPosition(
      (pos) => applyPosition(pos.coords.latitude, pos.coords.longitude, pos.coords.heading),
      (err) => {
        if (initialOrigin) {
          setLoc({ status: 'ready', point: initialOrigin })
          lastPointRef.current = initialOrigin
          return
        }
        if (err.code === err.PERMISSION_DENIED) {
          setLoc({
            status: 'denied',
            message: 'Allow location so we can set your Start point.',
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
  }, [applyPosition, initialOrigin])

  useEffect(() => {
    requestLocation()
  }, [requestLocation])

  useEffect(() => {
    if (!navigating) return
    if (typeof navigator === 'undefined' || !navigator.geolocation) return
    const watchId = navigator.geolocation.watchPosition(
      (pos) => applyPosition(pos.coords.latitude, pos.coords.longitude, pos.coords.heading),
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    )
    return () => navigator.geolocation.clearWatch(watchId)
  }, [navigating, applyPosition])

  useEffect(() => {
    let cancelled = false
    async function loadDestination() {
      if (!ready) {
        setDestError('Venue location is not available for this event yet.')
        setDestination(null)
        return
      }
      const direct = storedVenuePoint(event)
      if (direct) {
        setDestError(null)
        setDestination((prev) => (pointsEqual(prev, direct) ? prev : direct))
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
      setDestination((prev) => (pointsEqual(prev, point) ? prev : point))
    }
    void loadDestination()
    return () => {
      cancelled = true
    }
  }, [event, ready])

  // Coarse key so tiny GPS jitter doesn't rebuild the whole route.
  const originKey = origin ? `${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}` : ''
  const destKey = destination ? `${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}` : ''

  // Overview route: freeze while navigating so the path doesn't jump.
  useEffect(() => {
    if (navigating) return
    let cancelled = false
    async function loadRoute() {
      if (!origin || !destination) {
        setRouteInfo(null)
        setRouting(false)
        return
      }
      setRouting(true)
      try {
        const info = await fetchDrivingRoute(origin, destination)
        if (cancelled) return
        setRouteInfo(info)
      } finally {
        if (!cancelled) setRouting(false)
      }
    }
    void loadRoute()
    return () => {
      cancelled = true
    }
    // origin/destination objects change often; keys keep routing stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originKey, destKey, navigating])

  const exitNav = () => setNavigating(false)

  return (
    <div
      className={`relative w-full overflow-hidden bg-neutral-100 text-neutral-950 ${
        withBottomNav ? 'h-[calc(100dvh-5.75rem)]' : 'h-dvh'
      }`}
    >
      <div className="absolute inset-0">
        {destination || origin ? (
          <VenueMap
            origin={origin}
            destination={destination}
            route={routeInfo?.points ?? null}
            followUser={navigating}
            heading={heading}
            className="h-full w-full"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-neutral-500">
            {destError || 'Preparing map…'}
          </div>
        )}
      </div>

      {/* —— Active navigation (Google Maps style) —— */}
      {navigating ? (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] px-3 pt-3">
            <div className="pointer-events-auto flex items-stretch overflow-hidden rounded-2xl bg-[#0b8f4d] text-white shadow-[0_12px_28px_rgba(7,16,31,0.28)]">
              <div className="flex w-[4.75rem] shrink-0 flex-col items-center justify-center bg-black/15 px-2 py-3">
                <ManeuverIcon step={currentStep} className="h-9 w-9" />
                <p className="mt-1 text-sm font-bold leading-none">{stepDistance || '—'}</p>
              </div>
              <div className="min-w-0 flex-1 px-3 py-3">
                <p className="text-[17px] font-bold leading-snug tracking-tight">
                  {stepInstruction(currentStep)}
                </p>
                {nextStep && nextStep.type !== 'arrive' ? (
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-white/85">
                    Then <ManeuverIcon step={nextStep} className="h-4 w-4" />
                    <span className="truncate">{stepInstruction(nextStep)}</span>
                  </p>
                ) : (
                  <p className="mt-1 truncate text-sm font-medium text-white/85">
                    Toward {venue || title}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div
            className={`pointer-events-none absolute inset-x-0 z-[500] px-3 ${
              withBottomNav ? 'bottom-3' : 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
            }`}
          >
            <div className="pointer-events-auto overflow-hidden rounded-2xl bg-white shadow-[0_14px_36px_rgba(7,16,31,0.22)]">
              <div className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-2xl font-bold leading-none text-[#0b8f4d]">
                    {remainDuration || '—'}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-neutral-600">
                    {[remainDistance, etaLabel].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exitNav}
                  className="bu-press rounded-xl bg-[#ea4335] px-5 py-3 text-sm font-bold text-white shadow"
                >
                  Exit
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Overview card */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] px-3 pt-3">
            <div className="pointer-events-auto rounded-2xl border border-white/80 bg-white/95 p-3 shadow-[0_10px_28px_rgba(7,16,31,0.18)] backdrop-blur-md">
              <div className="flex items-start gap-2">
                {onBack ? (
                  <button
                    type="button"
                    onClick={onBack}
                    className="bu-press mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neutral-100"
                    aria-label="Back"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold leading-tight text-neutral-950">{title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-neutral-500">
                    {venue || 'Event venue'}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2 rounded-xl bg-neutral-50 px-3 py-2.5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#22e0ff] ring-2 ring-[#0b1733]" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-400">Start</p>
                    <p className="truncate text-sm font-semibold text-neutral-900">
                      {origin
                        ? 'Your current location'
                        : loc.status === 'loading'
                          ? 'Finding your location…'
                          : 'Location needed'}
                    </p>
                  </div>
                </div>
                <div className="ml-[4px] h-4 w-px bg-neutral-300" />
                <div className="flex items-start gap-2.5">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-400">End</p>
                    <p className="line-clamp-2 text-sm font-semibold text-neutral-900">
                      {venue || title}
                    </p>
                  </div>
                </div>
              </div>

              {(distanceLabel || durationLabel) && (
                <p className="mt-2 text-xs font-semibold text-[color:var(--bu-navy,#0b1733)]">
                  {[durationLabel, distanceLabel].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div
            className={`pointer-events-none absolute inset-x-0 z-[500] px-3 ${
              withBottomNav ? 'bottom-3' : 'bottom-[max(0.75rem,env(safe-area-inset-bottom))]'
            }`}
          >
            {(loc.status === 'denied' || loc.status === 'error') && (
              <div className="pointer-events-auto mb-2">
                <button
                  type="button"
                  onClick={requestLocation}
                  className="bu-press flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-[color:var(--bu-navy,#0b1733)] shadow-lg"
                >
                  <LocateFixed className="h-4 w-4" />
                  Use my current location
                </button>
                <p className="mt-1.5 text-center text-[11px] text-neutral-600">
                  {loc.status === 'denied' || loc.status === 'error' ? loc.message : null}
                </p>
              </div>
            )}

            {(loc.status === 'loading' || routing) && !destError ? (
              <div className="mb-2 flex justify-center">
                <span className="rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-neutral-600 shadow">
                  {loc.status === 'loading' ? 'Finding Start…' : 'Drawing route…'}
                </span>
              </div>
            ) : null}

            {destError ? (
              <p className="mb-2 rounded-2xl bg-white/95 px-3 py-2 text-center text-xs font-medium text-red-600 shadow">
                {destError}
              </p>
            ) : null}

            {canStart ? (
              <div className="pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setNavigating(true)}
                  className="bu-press flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1a73e8] px-4 py-3.5 text-sm font-bold text-white shadow-lg"
                >
                  <Navigation className="h-4 w-4" />
                  Start
                </button>
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
