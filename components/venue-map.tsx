'use client'

import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import type { GeoPoint } from '@/lib/maps/venue'

type Props = {
  origin: GeoPoint | null
  destination: GeoPoint | null
  route: GeoPoint[] | null
  /** Active turn-by-turn navigation. */
  followUser?: boolean
  /** Degrees clockwise from north (GPS heading). */
  heading?: number | null
  className?: string
}

function divIcon(
  L: typeof import('leaflet'),
  html: string,
  className: string,
  size: [number, number],
  anchor: [number, number],
) {
  return L.divIcon({
    className,
    html,
    iconSize: size,
    iconAnchor: anchor,
  })
}

export function VenueMap({
  origin,
  destination,
  route,
  followUser = false,
  heading = null,
  className,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<import('leaflet').Map | null>(null)
  const layerRef = useRef<import('leaflet').LayerGroup | null>(null)
  const LRef = useRef<typeof import('leaflet') | null>(null)
  const [mapReady, setMapReady] = useState(0)
  const followRef = useRef(followUser)
  followRef.current = followUser

  useEffect(() => {
    let cancelled = false
    let resizeObserver: ResizeObserver | null = null

    async function mount() {
      const host = hostRef.current
      if (!host || mapRef.current) return

      const leaflet = await import('leaflet')
      const L = leaflet.default
      if (cancelled || !hostRef.current || mapRef.current) return
      LRef.current = leaflet

      host.replaceChildren()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (host as any)._leaflet_id

      const center = destination || origin || { lat: 6.5244, lng: 3.3792 }
      const map = L.map(host, {
        zoomControl: false,
        attributionControl: false,
      }).setView([center.lat, center.lng], 14)

      if (cancelled) {
        map.remove()
        return
      }

      L.control.zoom({ position: 'bottomright' }).addTo(map)
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map)

      layerRef.current = L.layerGroup().addTo(map)
      mapRef.current = map
      setMapReady((n) => n + 1)

      const invalidate = () => map.invalidateSize({ animate: false })
      window.setTimeout(invalidate, 50)
      window.setTimeout(invalidate, 250)
      resizeObserver = new ResizeObserver(() => invalidate())
      resizeObserver.observe(host)
    }

    void mount()
    return () => {
      cancelled = true
      resizeObserver?.disconnect()
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
      layerRef.current = null
      LRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!mapReady) return
    const map = mapRef.current
    const Lmod = LRef.current
    const layers = layerRef.current
    if (!map || !Lmod || !layers) return

    const L = Lmod.default
    layers.clearLayers()

    const bounds: import('leaflet').LatLngExpression[] = []

    if (route && route.length > 1) {
      L.polyline(
        route.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#1a73e8',
          weight: followUser ? 8 : 6,
          opacity: 0.95,
          lineJoin: 'round',
          lineCap: 'round',
        },
      ).addTo(layers)
      if (!followUser) {
        bounds.push(...route.map((p) => [p.lat, p.lng] as [number, number]))
      }
    }

    if (destination) {
      const endIcon = divIcon(
        L,
        `<div style="display:flex;flex-direction:column;align-items:center;gap:2px">
          <span style="width:18px;height:18px;border-radius:999px;background:#ea4335;border:3px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.35)"></span>
        </div>`,
        'bu-map-end',
        [24, 24],
        [12, 12],
      )
      L.marker([destination.lat, destination.lng], { icon: endIcon, zIndexOffset: 650 }).addTo(layers)
      if (!followUser) bounds.push([destination.lat, destination.lng])
    }

    if (origin) {
      const rot = typeof heading === 'number' && Number.isFinite(heading) ? heading : 0
      if (followUser) {
        const navIcon = divIcon(
          L,
          `<div style="width:44px;height:44px;display:flex;align-items:center;justify-content:center;transform:rotate(${rot}deg)">
            <svg width="36" height="36" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
              <circle cx="18" cy="18" r="16" fill="rgba(26,115,232,0.18)"/>
              <path d="M18 4 L28 30 L18 24 L8 30 Z" fill="#1a73e8" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
            </svg>
          </div>`,
          'bu-map-nav',
          [44, 44],
          [22, 22],
        )
        L.marker([origin.lat, origin.lng], { icon: navIcon, zIndexOffset: 800 }).addTo(layers)
      } else {
        const startIcon = divIcon(
          L,
          `<div style="display:flex;flex-direction:column;align-items:center;gap:2px">
            <span style="background:#0b1733;color:#fff;font:700 10px/1 system-ui;padding:3px 6px;border-radius:999px">Start</span>
            <span style="width:16px;height:16px;border-radius:999px;background:#22e0ff;border:3px solid #0b1733;box-shadow:0 0 0 6px rgba(34,224,255,.25)"></span>
          </div>`,
          'bu-map-start',
          [64, 40],
          [32, 28],
        )
        L.marker([origin.lat, origin.lng], { icon: startIcon, zIndexOffset: 600 }).addTo(layers)
        bounds.push([origin.lat, origin.lng])
      }
    }

    map.invalidateSize({ animate: false })

    if (followRef.current && origin) {
      map.setView([origin.lat, origin.lng], Math.max(map.getZoom(), 17), { animate: true })
      return
    }

    if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [72, 72], maxZoom: 16 })
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 15)
    }
  }, [mapReady, origin, destination, route, followUser, heading])

  return <div ref={hostRef} className={className || 'h-full w-full'} />
}
