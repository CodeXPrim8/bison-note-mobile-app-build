import { readScanValue, writeScanValue } from '@/lib/scan-store'
import { isBankSendMaintenanceError } from '@/lib/wallet/bank-send-copy'

export {
  BANK_SEND_MAINTENANCE_NOTICE,
  friendlyBankSendFailureMessage,
  isBankSendMaintenanceError,
} from '@/lib/wallet/bank-send-copy'

const KEY = 'bank_send_maintenance'

export type BankSendMaintenance = {
  active: boolean
  since?: string | null
  cleared_at?: string | null
}

export async function getBankSendMaintenance(): Promise<BankSendMaintenance> {
  const value = await readScanValue<BankSendMaintenance>(KEY)
  if (!value || typeof value !== 'object') return { active: false }
  return {
    active: Boolean((value as BankSendMaintenance).active),
    since: (value as BankSendMaintenance).since ?? null,
    cleared_at: (value as BankSendMaintenance).cleared_at ?? null,
  }
}

export async function setBankSendMaintenanceActive(active: boolean) {
  const now = new Date().toISOString()
  const current = await getBankSendMaintenance()
  if (active) {
    if (current.active) return current
    const next: BankSendMaintenance = { active: true, since: now, cleared_at: null }
    await writeScanValue(KEY, next)
    return next
  }
  if (!current.active) return current
  const next: BankSendMaintenance = {
    active: false,
    since: current.since ?? null,
    cleared_at: now,
  }
  await writeScanValue(KEY, next)
  return next
}

export function shouldActivateBankSendMaintenance(message: string) {
  return isBankSendMaintenanceError(message)
}
