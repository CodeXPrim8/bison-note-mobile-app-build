import { handleRouteError, successResponse } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'
import { displayNameFromUser } from '@/lib/admin/platform'
import { vtpassBalance } from '@/lib/vtu/vtpass'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type Product = 'airtime' | 'data' | 'electricity' | 'tv'
const PRODUCTS: Product[] = ['airtime', 'data', 'electricity', 'tv']
const WINDOW_DAYS = 60
const CHART_DAYS = 14

/** VTpass commission rates; used only when a sale did not record VTpass's own figure. */
const AIRTIME_DATA_RATE: Record<string, number> = { mtn: 0.03, airtel: 0.034, glo: 0.04, '9mobile': 0.04 }
const ELECTRICITY_RATE: Record<string, number> = { 'abuja-electric': 0.012 }
const TV_RATE: Record<string, number> = { dstv: 0.015, gotv: 0.015, startimes: 0.02, showmax: 0.015 }

function asMeta(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function lagosDay(iso: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(iso))
}

function lastLagosDays(n: number) {
  const days: string[] = []
  for (let i = n - 1; i >= 0; i--) days.push(lagosDay(new Date(Date.now() - i * 86_400_000).toISOString()))
  return days
}

function estimatedRate(product: Product, meta: Record<string, unknown>) {
  if (product === 'airtime' || product === 'data') return AIRTIME_DATA_RATE[String(meta.network ?? '')] ?? 0.03
  if (product === 'electricity') return ELECTRICITY_RATE[String(meta.disco ?? '')] ?? 0.01
  return TV_RATE[String(meta.provider ?? '')] ?? 0.015
}

function providerLabel(product: Product, meta: Record<string, unknown>) {
  if (product === 'airtime') return String(meta.network ?? '').toUpperCase()
  if (product === 'data') return [String(meta.network ?? '').toUpperCase(), meta.data_label].filter(Boolean).join(' · ')
  if (product === 'electricity') {
    return [meta.disco_name || meta.disco, meta.meter_type].filter(Boolean).join(' · ')
  }
  return [meta.provider_name || meta.provider, meta.bouquet].filter(Boolean).join(' · ')
}

function recipient(product: Product, meta: Record<string, unknown>) {
  if (product === 'electricity') return String(meta.meter_number ?? '')
  if (product === 'tv') return String(meta.smartcard ?? '')
  return String(meta.phone ?? '')
}

export async function GET() {
  try {
    const { db } = await requireAdmin()
    const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString()

    const [ledgerRes, balance] = await Promise.all([
      db
        .from('bu_wallet_ledger')
        .select('user_id, direction, type, naira, reference, created_at, metadata')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(8000),
      vtpassBalance(),
    ])
    if (ledgerRes.error) throw ledgerRes.error

    const rows = (ledgerRes.data ?? []) as Array<Record<string, unknown>>
    const cashbackByRef = new Map<string, number>()
    for (const row of rows) {
      const meta = asMeta(row.metadata)
      if (meta.cashback === true && row.direction === 'credit') {
        const ref = String(meta.original_reference ?? '')
        if (ref) cashbackByRef.set(ref, (cashbackByRef.get(ref) ?? 0) + (Number(row.naira) || 0))
      }
    }

    const purchases = rows.filter((row) => {
      const kind = String(asMeta(row.metadata).kind ?? '') as Product
      return row.direction === 'debit' && PRODUCTS.includes(kind)
    })

    const userIds = [...new Set(purchases.map((row) => String(row.user_id)))]
    const names = new Map<string, { name: string; phone: string | null }>()
    if (userIds.length) {
      const usersRes = await db
        .from('users')
        .select('id, first_name, last_name, account_name, email, phone_number')
        .in('id', userIds)
      for (const user of (usersRes.data ?? []) as Array<Record<string, unknown>>) {
        names.set(String(user.id), {
          name: displayNameFromUser(user),
          phone: user.phone_number ? String(user.phone_number) : null,
        })
      }
    }

    const orders = purchases.map((row) => {
      const meta = asMeta(row.metadata)
      const product = String(meta.kind) as Product
      const reference = String(row.reference ?? meta.reference ?? '')
      const face = Number(meta.face_naira ?? meta.naira ?? row.naira) || 0
      const refunded = meta.reversed === true || meta.fulfillment === 'reversed' || Boolean(meta.reversed_by)
      const recorded = Number(meta.commission_naira)
      const commissionEstimated = !Number.isFinite(recorded)
      const commission = refunded ? 0 : commissionEstimated ? Math.round(face * estimatedRate(product, meta) * 100) / 100 : recorded
      const user = names.get(String(row.user_id))
      return {
        reference,
        created_at: String(row.created_at),
        day: lagosDay(String(row.created_at)),
        user_id: String(row.user_id),
        user_name: user?.name ?? 'ɃU member',
        user_phone: user?.phone ?? null,
        product,
        provider: providerLabel(product, meta),
        recipient: recipient(product, meta),
        face,
        debit: Number(row.naira) || face,
        commission,
        commission_estimated: commissionEstimated,
        cashback: refunded ? 0 : cashbackByRef.get(reference) ?? 0,
        status: refunded ? ('refunded' as const) : ('delivered' as const),
        token: meta.token ? String(meta.token) : null,
      }
    })

    const today = lagosDay(new Date().toISOString())
    const monthPrefix = today.slice(0, 7)
    const delivered = orders.filter((o) => o.status === 'delivered')
    const monthDelivered = delivered.filter((o) => o.day.startsWith(monthPrefix))
    const monthRefunded = orders.filter((o) => o.status === 'refunded' && o.day.startsWith(monthPrefix))
    const sum = (list: typeof orders, key: 'face' | 'commission' | 'cashback') =>
      Math.round(list.reduce((total, o) => total + o[key], 0) * 100) / 100

    const byProduct = PRODUCTS.map((product) => {
      const list = monthDelivered.filter((o) => o.product === product)
      return {
        product,
        volume: sum(list, 'face'),
        orders: list.length,
        commission: sum(list, 'commission'),
        cashback: sum(list, 'cashback'),
      }
    })

    const days = lastLagosDays(CHART_DAYS)
    const series = {
      days,
      sales: days.map((day) => sum(delivered.filter((o) => o.day === day), 'face')),
      cashback: days.map((day) => sum(delivered.filter((o) => o.day === day), 'cashback')),
    }

    const todayDelivered = delivered.filter((o) => o.day === today)

    return successResponse({
      month_label: new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date()),
      totals: {
        sales: sum(monthDelivered, 'face'),
        orders: monthDelivered.length,
        refunded_orders: monthRefunded.length,
        commission: sum(monthDelivered, 'commission'),
        commission_estimated: monthDelivered.some((o) => o.commission_estimated),
        cashback: sum(monthDelivered, 'cashback'),
        today_sales: sum(todayDelivered, 'face'),
        today_orders: todayDelivered.length,
      },
      vtpass: balance,
      by_product: byProduct,
      series,
      orders: orders.slice(0, 300),
      window_days: WINDOW_DAYS,
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
