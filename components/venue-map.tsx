'use client'

import { useEffect, useRef } from 'react'
import 'leaflet/dist/leaflet.css'
import type { GeoPoint } from '@/lib/maps/venue'

type Props = {
  origin: GeoPoint | null
  destination: GeoPoint | null
  route: GeoPoint[] | null
  className?: string
}

export function VenueMap({ origin, destination, route, className }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<import('leaflet').Map | null>(null)

  useEffect(() => {
    let cancelled = false
    let map: import('leaflet').Map | null = null

    async function mount() {
      if (!hostRef.current) return
      const L = (await import('leaflet')).default
      if (cancelled || !hostRef.current) return

      // Fix default marker icons in bundlers.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (L.Icon.Default.prototype as any)._getIconUrl
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      })

      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }

      const center = destination || origin || { lat: 6.5244, lng: 3.3792 }
      map = L.map(hostRef.current, {
        zoomControl: true,
        attributionControl: true,
      }).setView([center.lat, center.lng], 14)

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap',
      }).addTo(map)

      const bounds: import('leaflet').LatLngExpression[] = []

      if (origin) {
        L.circleMarker([origin.lat, origin.lng], {
          radius: 8,
          color: '#0b1733',
          fillColor: '#22e0ff',
          fillOpacity: 1,
          weight: 2,
        })
          .addTo(map)
          .bindPopup('You are here')
        bounds.push([origin.lat, origin.lng])
      }

      if (destination) {
        L.marker([destination.lat, destination.lng]).addTo(map).bindPopup('Event venue')
        bounds.push([destination.lat, destination.lng])
      }

      if (route && route.length > 1) {
        const line = L.polyline(
          route.map((p) => [p.lat, p.lng] as [number, number]),
          { color: '#2f7bff', weight: 5, opacity: 0.9 },
        ).addTo(map)
        bounds.push(...line.getLatLngs() as import('leaflet').LatLngExpression[])
      } else if (origin && destination) {
        L.polyline(
          [
            [origin.lat, origin.lng],
            [destination.lat, destination.lng],
          ],
          { color: '#2f7bff', weight: 4, opacity: 0.75, dashArray: '8 8' },
        ).addTo(map)
      }

      if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [36, 36] })
      } else if (bounds.length === 1) {
        map.setView(bounds[0], 15)
      }

      mapRef.current = map
      // Leaflet needs a tick after layout in mobile shells.
      window.setTimeout(() => map?.invalidateSize(), 80)
    }

    void mount()
    return () => {
      cancelled = true
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [origin, destination, route])

  return <div ref={hostRef} className={className || 'h-full w-full'} />
}
