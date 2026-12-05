'use client'

import { useEffect } from 'react'
import { Navigation } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TicketPass, type TicketPassTicket } from '@/components/ticket-pass'
import { isCheckedInTicket } from '@/lib/events/sale'
import {
  canShowVenueDirections,
  openVenueInGoogleMaps,
  type VenueCoords,
} from '@/lib/maps/venue'

export function ticketEventDirectionsPayload(ticket: TicketPassTicket): VenueCoords | null {
  const event = ticket.event
  if (!event || !canShowVenueDirections(event)) return null
  return {
    title: event.title,
    venue_name: event.venue_name,
    venue_address: event.venue_address,
    venue_lat: event.venue_lat,
    venue_lng: event.venue_lng,
    location: (event as { location?: string | null }).location ?? null,
  }
}

export function TicketAdmitCard({
  ticket,
  qr,
  onClose,
  onDirection,
}: {
  ticket: TicketPassTicket
  qr?: string
  onClose?: () => void
  /** Optional hook after opening Google Maps (e.g. close the ticket sheet). */
  onDirection?: (event: VenueCoords) => void
}) {
  const payload = ticketEventDirectionsPayload(ticket)
  // Used / checked-in tickets no longer need venue directions.
  const showDirection = Boolean(payload) && !isCheckedInTicket(ticket)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/80 backdrop-blur-md">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close ticket" onClick={onClose} />
      <div className="relative mx-auto flex min-h-full max-w-sm flex-col justify-center px-4 py-10">
        <TicketPass ticket={ticket} qr={qr} variant="full" />
        {(onClose || showDirection) && (
          <div className="relative z-10 mt-5 flex items-center gap-3">
            {onClose ? (
              <Button className="min-w-0 flex-1" variant="secondary" onClick={onClose}>
                Close
              </Button>
            ) : null}
            {showDirection && payload ? (
              <Button
                className="min-w-0 flex-1 gap-1.5"
                variant={onClose ? 'default' : 'secondary'}
                onClick={() => {
                  openVenueInGoogleMaps(payload)
                  onDirection?.(payload)
                }}
              >
                <Navigation className="h-4 w-4" />
                Direction
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
