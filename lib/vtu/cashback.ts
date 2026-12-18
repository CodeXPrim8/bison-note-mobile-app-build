import type { SupabaseClient } from '@supabase/supabase-js'
import { roundMoney } from '@/lib/bu-rate'
import { moveLiveWallet } from '@/lib/wallet/move'

export const VTU_CASHBACK_RATE = 0.02

export function vtuCashbackNaira(faceNaira: number) {
  return roundMoney(Math.max(0, faceNaira) * VTU_CASHBACK_RATE)
}

/** Credits opt-in cashback after a successful vend. Never throws — the purchase already succeeded. */
export async function creditVtuCashback(
  db: SupabaseClient,
  input: {
    userId: string
    faceNaira: number
    reference: string
    kind: 'airtime' | 'data' | 'electricity'
    label: string
  },
) {
  const reward = vtuCashbackNaira(input.faceNaira)
  if (!(reward > 0)) return 0
  try {
    // bu_tx_type has no 'cashback' value; 'refund' is the allowed credit type.
    await moveLiveWallet(db, {
      userId: input.userId,
      naira: reward,
      direction: 'credit',
      type: 'refund',
      description: `2% Cashback · ${input.label}`,
      metadata: {
        kind: `${input.kind}_cashback`,
        cashback: true,
        cashback_percent: VTU_CASHBACK_RATE * 100,
        original_reference: input.reference,
        face_naira: input.faceNaira,
        move_id: `${input.reference}-cb`,
      },
    })
    return reward
  } catch (error) {
    console.error('vtu cashback credit failed', { reference: input.reference, reward, error })
    return 0
  }
}
