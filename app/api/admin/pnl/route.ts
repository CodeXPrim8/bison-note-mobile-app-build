import { handleRouteError, successResponse } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'
import {
  currentMonthId,
  foldPnL,
  formatMonthLabel,
  listRecentMonthIds,
  monthDayKeys,
  pnlFromPayment,
  pnlFromWalletRow,
  resolvePnLWindow,
  type PnLPoint,
} from '@/lib/admin/pnl'

function rangeBounds(days: string[]) {
  const start = days[0]
  const end = days[days.length - 1]
  if (!start || !end) {
    const today = new Date().toISOString().slice(0, 10)
    return { from: `${today}T00:00:00.000Z`, to: `${today}T23:59:59.999Z` }
  }
  return {
    from: `${start}T00:00:00.000Z`,
    to: `${end}T23:59:59.999Z`,
  }
}

export async function GET(request: Request) {
  try {
    const { db } = await requireAdmin()
    const url = new URL(request.url)
    const window = resolvePnLWindow({
      period: url.searchParams.get('period'),
      month: url.searchParams.get('month'),
    })
    const { from, to } = rangeBounds(window.days)

    // Also load enough history to fill month-summary chips (up to ~6 months).
    const monthIds = listRecentMonthIds(6)
    const oldestMonthDays = monthDayKeys(monthIds[monthIds.length - 1] || currentMonthId())
    const historyFrom = oldestMonthDays[0] ? `${oldestMonthDays[0]}T00:00:00.000Z` : from

    const [ledgerRes, txRes, paymentsRes] = await Promise.all([
      db
        .from('bu_wallet_ledger')
        .select('id, user_id, type, naira, direction, created_at, reference, metadata')
        .gte('created_at', historyFrom)
        .lte('created_at', to)
        .order('created_at', { ascending: false })
        .limit(8000),
      db
        .from('bu_transactions')
        .select('id, user_id, type, amount, status, created_at, metadata')
        .gte('created_at', historyFrom)
        .lte('created_at', to)
        .order('created_at', { ascending: false })
        .limit(4000),
      db
        .from('payments')
        .select('id, kind, amount, status, created_at, fulfilled_at, metadata, reference')
        .in('status', ['success', 'settled', 'paid'])
        .gte('created_at', historyFrom)
        .lte('created_at', to)
        .order('created_at', { ascending: false })
        .limit(8000),
    ])

    const ledger = (ledgerRes.error ? [] : (ledgerRes.data ?? [])) as Array<Record<string, unknown>>
    const txs = (txRes.error ? [] : (txRes.data ?? [])) as Array<Record<string, unknown>>
    const payments = (paymentsRes.error ? [] : (paymentsRes.data ?? [])) as Array<Record<string, unknown>>

    const pnlPoints: PnLPoint[] = []
    for (const row of ledger) {
      const point = pnlFromWalletRow(row)
      if (point) pnlPoints.push(point)
    }
    for (const row of txs) {
      const point = pnlFromWalletRow(row)
      if (point) pnlPoints.push(point)
    }
    for (const row of payments) {
      const point = pnlFromPayment(row)
      if (point) pnlPoints.push(point)
    }

    const windowStart = window.days[0] || ''
    const windowEnd = window.days[window.days.length - 1] || ''
    const windowPoints = pnlPoints.filter(
      (point) => (!windowStart || point.day >= windowStart) && (!windowEnd || point.day <= windowEnd),
    )
    const pnl = foldPnL(windowPoints, window.days)

    const months = monthIds.map((monthId) => {
      const days = monthDayKeys(monthId)
      const start = days[0] || ''
      const end = days[days.length - 1] || ''
      const points = pnlPoints.filter((point) => point.day >= start && point.day <= end)
      const folded = foldPnL(points, days)
      return {
        id: monthId,
        label: formatMonthLabel(monthId),
        earned: folded.earned,
        costs: folded.costs,
        net: folded.net,
        days: days.length,
      }
    })

    return successResponse({
      period: window.period,
      month: window.monthId,
      label: window.label,
      days: window.days,
      totals: {
        earned: pnl.earned,
        costs: pnl.costs,
        net: pnl.net,
      },
      series: pnl.series,
      daily: [...pnl.daily].reverse(),
      months,
      explain: {
        making:
          'Money Bucks keeps from the business — deposit spread, transfer fees we charge, and ticket service take.',
        losing:
          'What it costs Bucks to move money — Paystack bank-transfer fees and stamp duty on withdrawals.',
        net: 'Net P&L means profit and loss: Making minus Losing. Positive = ahead after costs. Negative = costs beat income in this window.',
      },
    })
  } catch (error) {
    return handleRouteError(error)
  }
}
