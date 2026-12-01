/** Guest-facing bank-send copy — safe for Client Components. */

export function isBankSendMaintenanceError(message: string) {
  return /BANK_SEND_MAINTENANCE|paused transfers|squad payout wallet|needs funding|settlement balance is too low|transfers are not available|third party payouts|payouts? (are|is) on hold|bank payouts are not (available|configured)|paystack|squad/i.test(
    message,
  )
}

export function friendlyBankSendFailureMessage(accountName?: string | null) {
  const name = String(accountName || '')
    .trim()
    .replace(/\s+/g, ' ')
  if (name) {
    return `Sorry — we couldn't send to bank right now. Your ɃU is safe. Try sending ɃU directly to ${name} instead.`
  }
  return `Sorry — we couldn't send to bank right now. Your ɃU is safe. Try sending ɃU directly to the person instead.`
}

export const BANK_SEND_MAINTENANCE_NOTICE =
  'Sending money from Ƀucks to bank is under maintenance while we strengthen the system and make transactions more seamless for everyone. Please try again shortly, or send ɃU directly to the person.'
