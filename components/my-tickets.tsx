'use client'

import { useCallback, useEffect, useState } from 'react'
import { Ticket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import QRCode from 'qrcode'
import { useAccount } from '@/components/account-store'
import { isCheckedInTicket, isEventUpcoming } from '@/lib/events/sale'
import { ticketQrScanString } from '@/lib/tickets/qr-generator'
import { TicketAdmitCard } from '@/components/ticket-admit'
import { TicketPass } from '@/components/ticket-pass'
import VenueDirections from '@/components/venue-directions'
import type { VenueCoords } from '@/lib/maps/venue'
import type { EventRecord, TicketRecord, TicketTier } from '@/lib/types/database'
import { readSessionSnapshot, writeSessionSnapshot, bindAccountSnapshots } from '@/lib/session-snapshot'

interface TicketRow extends TicketRecord {
  event: EventRecord | null
  tier: TicketTier | null
  display_status: string
}

const SNAPSHOT_KEY = 'bu_my_tickets'

function readCachedTickets(): TicketRow[] {
  const cached = readSessionSnapshot<TicketRow[]>(SNAPSHOT_KEY)
  return Array.isArray(cached) ? cached : []
}

export default function MyTickets({
  onNavigate,
  ticketId,
}: {
  onNavigate?: (page: string, data?: unknown) => void
  ticketId?: string
}) {
  const { userId } = useAccount()
  const [tickets, setTickets] = useState<TicketRow[]>(() => readCachedTickets())
  const [selectedQr, setSelectedQr] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [selected, setSelected] = useState<TicketRow | null>(null)
  const [directions, setDirections] = useState<VenueCoords | null>(null)
  const [ready, setReady] = useState(() => readCachedTickets().length > 0)

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      bindAccountSnapshots(userId || null)
      if (!opts?.silent) {
        const cached = readCachedTickets()
        if (cached.length) {
          setTickets(cached)
          setReady(true)
        }
      }

      try {
        const res = await fetch('/api/tickets/mine', { credentials: 'include', cache: 'no-store' })
        const json = await res.json()
        if (!json.status) {
          if (!opts?.silent) {
            setTickets((current) => {
              if (!current.length) setMessage(json.message ?? 'Sign in to see tickets.')
              return current
            })
          }
          setReady(true)
          return
        }
        const list = (json.data ?? []) as TicketRow[]
        setTickets(list)
        setMessage(null)
        writeSessionSnapshot(SNAPSHOT_KEY, list)
        setSelected((current) => {
          const wanted = ticketId || current?.id
          if (!wanted) return current
          const match = list.find((ticket) => ticket.id === wanted)
          if (match && (isEventUpcoming(match.event) || isCheckedInTicket(match))) return match
          return current
        })
        setReady(true)
      } catch {
        setReady(true)
        if (!opts?.silent) {
          setTickets((current) => {
            if (!current.length) setMessage('Could not load tickets')
            return current
          })
        }
      }
    },
    [ticketId, userId],
  )

  useEffect(() => {
    void load()
    function onVisible() {
      if (document.visibilityState === 'visible') void load({ silent: true })
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(() => void load({ silent: true }), 45_000)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.clearInterval(timer)
    }
  }, [load])

  useEffect(() => {
    if (!ticketId || selected) return
    const match = tickets.find((ticket) => ticket.id === ticketId)
    if (match && (isEventUpcoming(match.event) || isCheckedInTicket(match))) {
      setSelected(match)
    }
  }, [ticketId, tickets, selected])

  // Build QR only for the open pass — list view never shows codes.
  useEffect(() => {
    let cancelled = false
    async function renderSelected() {
      if (!selected || isCheckedInTicket(selected)) {
        setSelectedQr(null)
        return
      }
      if (!selected.qr_code_data && !selected.checkin_code) {
        setSelectedQr(null)
        return
      }
      try {
        const dataUrl = await QRCode.toDataURL(ticketQrScanString(selected), {
          width: 420,
          margin: 1,
          color: { dark: '#111111', light: '#ffffff' },
        })
        if (!cancelled) setSelectedQr(dataUrl)
      } catch {
        if (!cancelled) setSelectedQr(null)
      }
    }
    void renderSelected()
    return () => {
      cancelled = true
    }
  }, [selected])

  if (!ready) {
    return (
      <div className="px-4 pb-24 pt-10 text-center">
        <p className="text-sm text-muted-foreground">Loading tickets…</p>
      </div>
    )
  }

  const upcoming = tickets.filter((ticket) => isEventUpcoming(ticket.event) || isCheckedInTicket(ticket))
  const pastCount = tickets.length - upcoming.length

  if (upcoming.length === 0) {
    return (
      <div className="px-4 pb-24 pt-10 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-neutral-950 text-white">
          <Ticket className="h-7 w-7" strokeWidth={2} />
        </div>
        <h2 className="text-2xl font-bold">No upcoming tickets</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {pastCount
            ? 'Events you already attended are in History.'
            : "You don't have any event tickets yet."}
        </p>
        {!pastCount && (
          <p className="mt-1 text-sm text-muted-foreground">Explore upcoming events to find your next celebration.</p>
        )}
        {message && !pastCount && <p className="mt-3 text-xs text-muted-foreground">{message}</p>}
        <Button className="mt-6" onClick={() => onNavigate?.(pastCount ? 'history' : 'events')}>
          {pastCount ? 'Open history' : 'Explore Events'}
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5 px-4 pb-24 pt-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-primary">Gate pass</p>
        <h2 className="mt-1 text-2xl font-bold">My tickets</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {upcoming.length} upcoming {upcoming.length === 1 ? 'pass' : 'passes'}
        </p>
      </div>
      {upcoming.map((ticket) => (
        <TicketPass key={ticket.id} ticket={ticket} variant="list" onOpen={() => setSelected(ticket)} />
      ))}
      {selected && (
        <TicketAdmitCard
          ticket={selected}
          qr={selectedQr || undefined}
          onClose={() => {
            setSelected(null)
            setSelectedQr(null)
          }}
          onDirection={(event) => {
            setSelected(null)
            setSelectedQr(null)
            setDirections(event)
          }}
        />
      )}
      {directions ? (
        <VenueDirections event={directions} onBack={() => setDirections(null)} />
      ) : null}
    </div>
  )
}
