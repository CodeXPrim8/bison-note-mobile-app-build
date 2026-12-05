'use client'

import { ExternalLink, MapPinned, Navigation } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { eventVenueLabel } from '@/lib/events/event-details'
import {
  canShowVenueDirections,
  googleMapsDirectionsUrl,
  googleMapsEmbedUrl,
  type VenueCoords,
} from '@/lib/maps/venue'

export function VenueMapDialog({
  open,
  onOpenChange,
  event,
  title,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  event?: VenueCoords | null
  title?: string | null
}) {
  const venue = eventVenueLabel(event) || String(event?.location || '').trim()
  const embed = googleMapsEmbedUrl(event)
  const directions = googleMapsDirectionsUrl(null, event)
  const ready = canShowVenueDirections(event) && Boolean(embed)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName="!z-[90]"
        className="!z-[90] max-w-md gap-0 overflow-hidden rounded-[28px] border-white/70 bg-white p-0 text-neutral-950 sm:rounded-[28px]"
      >
        <DialogHeader className="space-y-1 border-b border-neutral-100 px-5 pb-3 pt-5 text-left">
          <DialogTitle className="flex items-center gap-2 text-lg font-bold tracking-tight text-[color:var(--bu-navy)]">
            <MapPinned className="h-5 w-5 shrink-0 text-[color:var(--bu-cyan,#22e0ff)]" />
            Direction
          </DialogTitle>
          <DialogDescription className="text-sm text-neutral-500">
            {title ? `${title} · ` : ''}
            {venue || 'Event venue'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 p-4">
          <div className="relative overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-100 shadow-inner">
            {ready ? (
              <iframe
                title="Event venue map"
                src={embed!}
                className="h-[280px] w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            ) : (
              <div className="flex h-[220px] items-center justify-center px-6 text-center text-sm text-neutral-500">
                Venue location is not available for this event yet.
              </div>
            )}
          </div>

          {venue ? (
            <div className="rounded-2xl bg-neutral-50 px-3 py-2.5 text-sm text-neutral-700">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Venue</p>
              <p className="mt-0.5 font-medium leading-snug">{venue}</p>
            </div>
          ) : null}

          {directions ? (
            <a
              href={directions}
              target="_blank"
              rel="noreferrer"
              className="bu-press flex w-full items-center justify-center gap-2 rounded-2xl bg-[color:var(--bu-navy,#0b1733)] px-4 py-3 text-sm font-semibold text-white"
            >
              <Navigation className="h-4 w-4" />
              Open in Google Maps
              <ExternalLink className="h-3.5 w-3.5 opacity-70" />
            </a>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
