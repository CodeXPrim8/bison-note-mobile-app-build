import type { SupabaseClient } from '@supabase/supabase-js'
import type { VtpassPayResult } from '@/lib/vtu/vtpass'

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

/** VTpass reports its commission on every successful pay response. */
export function vtpassCommissionNaira(raw: unknown): number | null {
  const body = asRecord(raw)
  const content = asRecord(body?.content)
  const tx = asRecord(content?.transactions)
  const details = asRecord(tx?.commission_details) ?? asRecord(content?.commission_details) ?? asRecord(body?.commission_details)
  const value = Number(details?.amount ?? tx?.commission)
  return Number.isFinite(value) ? value : null
}

/**
 * Mark a purchase debit as delivered once VTpass confirms it.
 * The auto-reverse sweep refunds anything still `queued`, so this must run on every success.
 * Never throws — the customer already has their airtime/data/token.
 */
export async function markVtuDelivered(
  db: SupabaseClient,
  input: { userId: string; reference: string; pay: VtpassPayResult },
) {
  try {
    const row = await db
      .from('bu_wallet_ledger')
      .select('metadata')
      .eq('user_id', input.userId)
      .eq('reference', input.reference)
      .maybeSingle()
    if (row.error || !row.data) {
      console.error('vtu mark delivered: ledger row not found', { reference: input.reference, error: row.error?.message })
      return
    }
    const meta = asRecord(row.data.metadata) ?? {}
    const commission = vtpassCommissionNaira(input.pay.raw)
    const update = await db
      .from('bu_wallet_ledger')
      .update({
        metadata: {
          ...meta,
          fulfillment: 'delivered',
          delivered_at: new Date().toISOString(),
          transaction_id: input.pay.transactionId,
          provider_status: input.pay.status,
          ...(input.pay.token ? { token: input.pay.token } : {}),
          ...(input.pay.units ? { units: input.pay.units } : {}),
          ...(commission != null ? { commission_naira: commission } : {}),
        },
      })
      .eq('user_id', input.userId)
      .eq('reference', input.reference)
    if (update.error) {
      console.error('vtu mark delivered failed', { reference: input.reference, error: update.error.message })
    }
  } catch (error) {
    console.error('vtu mark delivered failed', { reference: input.reference, error })
  }
}
