'use client'

import { useMemo, useState } from 'react'
import { TicketAdmitCard } from '@/components/ticket-admit'
import type { TicketPassTicket } from '@/components/ticket-pass'
import VenueDirections from '@/components/venue-directions'
import type { VenueCoords } from '@/lib/maps/venue'

const SAMPLE_EVENT = {
  id: 'preview-event',
  title: 'VIP Christmas Party',
  start_time: '2026-12-25T01:00:00+01:00',
  end_time: '2026-12-25T12:00:00+01:00',
  venue_name: 'Clemx Technologies LTD',
  venue_address: '3 Balogun Street, Ikeja Lagos Anifowoshe',
  venue_lat: 6.6018,
  venue_lng: 3.3515,
  cover_image_url: null,
  status: 'published',
} as const

export default function VenueDirectionPreviewPage() {
  const [ticketOpen, setTicketOpen] = useState(true)
  const [directions, setDirections] = useState<VenueCoords | null>(null)

  const ticket = useMemo(
    () =>
      ({
        id: 'preview-ticket',
        event_id: SAMPLE_EVENT.id,
        status: 'paid',
        amount_paid: 100,
        buyer_name: 'BU guest',
        checkin_code: '8HR7TG',
        ticket_number: 'BU-PREVIEW',
        event: SAMPLE_EVENT as unknown as TicketPassTicket['event'],
        tier: { id: 't1', name: 'VIP', price: 100 } as TicketPassTicket['tier'],
        display_status: 'VALID',
      }) as TicketPassTicket,
    [],
  )

  if (directions) {
    return (
      <div className="min-h-dvh bg-[color:var(--bu-page,#eef3fb)]">
        <div className="mx-auto max-w-md">
          <VenueDirections
            event={directions}
            initialOrigin={{ lat: 6.5244, lng: 3.3792 }}
            onBack={() => {
              setDirections(null)
              setTicketOpen(true)
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-[#07101f] px-4 py-8 text-white">
      <div className="mx-auto max-w-md space-y-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#22e0ff]">Preview</p>
          <h1 className="mt-1 text-2xl font-bold">Ticket Direction</h1>
          <p className="mt-1 text-sm text-white/65">
            Close left · Direction right. Direction opens an in-app page: map route from your current location to the
            event venue.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setTicketOpen(true)}
          className="w-full rounded-2xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold"
        >
          Open ticket overlay
        </button>
      </div>

      {ticketOpen ? (
        <TicketAdmitCard
          ticket={ticket}
          qr=""
          onClose={() => setTicketOpen(false)}
          onDirection={(event) => {
            setTicketOpen(false)
            setDirections(event)
          }}
        />
      ) : null}
    </div>
  )
}
