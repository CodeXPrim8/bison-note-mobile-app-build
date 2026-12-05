import { handleRouteError, successResponse } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import { createDataClient } from '@/lib/supabase/data'
import { fetchMyLiveTickets, withLiveTiers } from '@/lib/events/live'
import { eventEndsAt } from '@/lib/events/sale'
import { publicTicketStatus } from '@/lib/types/database'

/** Enough columns for list + admit pass without dragging unused event blobs. */
const EVENT_COLUMNS = [
  'id',
  'title',
  'name',
  'slug',
  'description',
  'date',
  'start_time',
  'end_time',
  'location',
  'venue_name',
  'venue_address',
  'venue_lat',
  'venue_lng',
  'image_url',
  'cover_image_url',
  'ticket_types',
  'ticket_tiers',
  'tickets_enabled',
  'ticket_price_bu',
  'max_tickets',
  'max_guests',
  'tickets_sold',
  'status',
  'visibility',
  'is_public',
  'details',
  'celebrant_id',
  'organizer_id',
  'created_at',
  'updated_at',
].join(', ')

export async function GET() {
  try {
    const user = await requireUser()
    // requireUser already decoded bu_session when present — reuse phone fields from it.
    const phone =
      ('phone_e164' in user && typeof user.phone_e164 === 'string' && user.phone_e164) ||
      ('phone' in user && typeof user.phone === 'string' && user.phone) ||
      null

    const list = await fetchMyLiveTickets(
      user.id,
      {
        email: user.email,
        phone,
      },
      { websiteIssuedOnly: true },
    )

    const eventIds = [...new Set(list.map((ticket) => ticket.event_id).filter(Boolean))]
    const db = createDataClient()
    const events = eventIds.length
      ? await db.from('events').select(EVENT_COLUMNS).in('id', eventIds)
      : { data: [] as Record<string, unknown>[], error: null }

    // Some live schemas omit columns — fall back once rather than failing the whole list.
    let eventRows = (events.data as Record<string, unknown>[] | null) ?? []
    if (events.error && eventIds.length) {
      const full = await db.from('events').select('*').in('id', eventIds)
      eventRows = (full.data as Record<string, unknown>[] | null) ?? []
    }

    const eventMap = new Map(eventRows.map((row) => [String(row.id), withLiveTiers(row)]))

    return successResponse(
      list.map((ticket) => {
        const packed = eventMap.get(ticket.event_id) ?? null
        return {
          ...ticket,
          event: packed,
          tier: packed?.ticket_tiers?.find((tier) => tier.id === ticket.tier_id) ?? packed?.ticket_tiers?.[0] ?? null,
          display_status: publicTicketStatus(
            ticket.status,
            packed ? eventEndsAt(packed).toISOString() : undefined,
          ),
        }
      }),
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
