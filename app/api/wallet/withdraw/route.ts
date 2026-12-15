import { z } from 'zod'
import { randomUUID } from 'crypto'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireUser } from '@/lib/api/session'
import {
  bankSendChargeDescription,
  getBuNairaValue,
  quoteWithdrawBu,
  roundMoney,
  WalletAmountError,
  BU_MIN_WITHDRAW,
} from '@/lib/bu-rate'
import { getPlatformSettings, getUserControl } from '@/lib/admin/platform'
import { createDataClient } from '@/lib/supabase/data'
import { readBuSession } from '@/lib/auth/bu-session'
import { resolveLiveCelebrantId } from '@/lib/events/live'
import { isPaystackConfigured, isSquadConfigured } from '@/lib/env'
import { sumUnderFreeBankVolumeToday } from '@/lib/wallet/free-quota'
import { NGN_BANKS, bankCodeFromName, displayBankName, offlineNgnBanks } from '@/lib/payments/ngn-banks'
import { creditFaceThenCharge, debitFaceThenCharge } from '@/lib/wallet/move'
import { pinSchema } from '@/lib/auth/pin'
import { verifySessionPin } from '@/lib/auth/verify-session-pin'
import { resolveNuban } from '@/lib/payments/paystack'
import { detectBankFromNuban } from '@/lib/payments/nuban-detect'
import {
  createPayoutRecipient,
  guestBanks,
  insertWithdrawalRow,
  listWithdrawalRows,
  markWithdrawalFailed,
  paystackPayoutMessage,
  publicWithdrawalLabel,
  publicWithdrawalStatus,
  sendWithdrawalPayout,
} from '@/lib/wallet/payout'
import {
  friendlyBankSendFailureMessage,
  getBankSendMaintenance,
  isBankSendMaintenanceError,
  setBankSendMaintenanceActive,
} from '@/lib/wallet/bank-send-maintenance'
import { recordBusinessPosBankSale } from '@/lib/pos/sales'
import { ensureLiveRecipientById } from '@/lib/auth/live-user'

const schema = z.object({
  amount: z.number().positive().optional(),
  bu: z.number().positive().optional(),
  bank_name: z.string().min(2),
  bank_code: z.string().min(2).optional(),
  account_number: z.string().regex(/^\d{10}$/, 'Account number must be a 10-digit NUBAN'),
  account_name: z.string().min(2).optional(),
  remark: z.string().max(160).optional(),
  pin: pinSchema,
  /** When set, guest paid a vendor bank-settlement POS QR — log it in POS History. */
  pos_vendor_user_id: z.string().uuid().optional(),
}).refine((body) => body.bu != null || body.amount != null, {
  message: 'Enter ɃU to send',
})

const resolveSchema = z.object({
  bank_code: z.string().min(2),
  account_number: z.string().regex(/^\d{10}$/, 'Account number must be a 10-digit NUBAN'),
})

const detectSchema = z.object({
  account_number: z.string().regex(/^\d{10}$/, 'Account number must be a 10-digit NUBAN'),
})

async function liveUser() {
  const user = await requireUser()
  const session = await readBuSession()
  const liveId =
    (await resolveLiveCelebrantId({
      id: user.id,
      email: user.email,
      phone: session?.phone_e164 || session?.phone || null,
    })) || user.id
  return { user, liveId }
}

function guestRow(row: Record<string, unknown>) {
  const status = String(row.status ?? 'pending')
  const account = String(row.account_number ?? '').replace(/\D/g, '')
  const bankName = String(row.bank_name ?? '')
  const bankCode = String(row.bank_code || bankCodeFromName(bankName) || '').trim()
  return {
    id: String(row.id),
    bu: Number(row.bu ?? 0),
    naira: Number(row.naira ?? 0),
    bank_name: bankName,
    bank_code: bankCode,
    account_name: String(row.account_name ?? ''),
    // Owner-only history: full NUBAN so Recent sends can refill the form.
    account_number: account,
    status,
    public_status: publicWithdrawalStatus(status),
    label: publicWithdrawalLabel(status),
    created_at: String(row.created_at ?? ''),
    paid_at: row.paid_at ? String(row.paid_at) : null,
  }
}

export async function GET(request: Request) {
  try {
    const { user, liveId } = await liveUser()
    const url = new URL(request.url)
    const accountNumber = url.searchParams.get('account_number')
    const bankCode = url.searchParams.get('bank_code')
    if (accountNumber && bankCode) {
      const parsed = resolveSchema.parse({ account_number: accountNumber, bank_code: bankCode })
      if (!isPaystackConfigured()) {
        throw new ApiError(503, 'PAYSTACK_REQUIRED', 'Bank payouts are not available right now.')
      }
      try {
        const resolved = await resolveNuban(parsed.account_number, parsed.bank_code)
        return successResponse({
          account_number: resolved.account_number,
          account_name: resolved.account_name,
          bank_code: parsed.bank_code,
        })
      } catch (error) {
        throw new ApiError(400, 'BANK_INVALID', paystackPayoutMessage(error))
      }
    }

    // OPay-style: NUBAN only → probe banks; return every match when phone wallets collide.
    if (accountNumber && !bankCode) {
      const parsed = detectSchema.parse({ account_number: accountNumber })
      if (!isPaystackConfigured()) {
        throw new ApiError(503, 'PAYSTACK_REQUIRED', 'Bank payouts are not available right now.')
      }
      const detected = await detectBankFromNuban(parsed.account_number, offlineNgnBanks())
      const matches = detected.matches
      if (!matches.length) {
        throw new ApiError(
          404,
          'BANK_NOT_DETECTED',
          'Could not detect the bank for this account number. Type the bank name and try again.',
        )
      }
      if (matches.length === 1) {
        return successResponse({
          ...matches[0],
          matches,
          ambiguous: false,
        })
      }
      return successResponse({
        account_number: parsed.account_number,
        matches,
        ambiguous: true,
      })
    }

    const lite = url.searchParams.get('lite') === '1'
    const db = tryCreateAdminClient() ?? createDataClient()
    const [withdrawalRows, maintenance] = await Promise.all([
      (async () => {
        let rows = await listWithdrawalRows(db, liveId, 50)
        if (!rows.length && liveId !== user.id) {
          rows = await listWithdrawalRows(db, user.id, 50)
        }
        return rows
      })(),
      getBankSendMaintenance().catch(() => ({ active: false })),
    ])
    // lite skips Paystack bank refresh so Recent sends can paint from withdrawals alone.
    const banks = lite ? offlineNgnBanks() : await guestBanks()
    return successResponse({
      withdrawals: withdrawalRows.map(guestRow),
      banks,
      min_withdraw_bu: BU_MIN_WITHDRAW,
      bank_send_maintenance: Boolean(maintenance.active),
    })
  } catch (error) {
    return handleRouteError(error)
  }
}

function guestPayoutFailureMessage(raw: string, accountName?: string | null) {
  if (raw === 'BANK_SEND_MAINTENANCE' || isBankSendMaintenanceError(raw)) {
    return friendlyBankSendFailureMessage(accountName)
  }
  if (/paystack|squad|payout wallet|third party|paused transfer/i.test(raw)) {
    return friendlyBankSendFailureMessage(accountName)
  }
  return raw
}

export async function POST(request: Request) {
  try {
    const { user, liveId } = await liveUser()
    const db = tryCreateAdminClient() ?? createDataClient()
    const body = schema.parse(await request.json())
    const session = await readBuSession()
    const phone = session?.phone_e164 || session?.phone

    const [control, sessionControl, settings, pinCheck] = await Promise.all([
      getUserControl(liveId, db),
      liveId === user.id ? Promise.resolve(null) : getUserControl(user.id, db),
      getPlatformSettings(db),
      verifySessionPin({
        userId: liveId,
        phone,
        pin: body.pin,
      }),
    ])
    const effectiveSessionControl = sessionControl ?? control
    if (control.suspended || control.deleted_at || effectiveSessionControl.suspended || effectiveSessionControl.deleted_at) {
      throw new ApiError(403, 'ACCOUNT_SUSPENDED', 'This ɃU account is suspended.')
    }
    if ('wrongPin' in pinCheck) {
      throw new ApiError(401, 'WRONG_PIN', 'Incorrect transaction PIN.')
    }
    if ('pinNotSet' in pinCheck) {
      throw new ApiError(400, 'PIN_NOT_SET', 'Create your transaction PIN at signup before sending to bank.')
    }

    const bankCode = (body.bank_code || bankCodeFromName(body.bank_name)).trim()
    if (!bankCode) {
      throw new ApiError(400, 'UNKNOWN_BANK', 'Choose a listed Nigerian bank.')
    }
    const bankName = displayBankName(
      NGN_BANKS.find((bank) => bank.code === bankCode)?.name ?? body.bank_name,
      bankCode,
    )
    const automatic = settings.withdrawal_mode !== 'manual'
    if (automatic && !isPaystackConfigured() && !isSquadConfigured()) {
      throw new ApiError(
        503,
        'PAYOUT_REQUIRED',
        'Bank payouts are not configured yet. Contact support or try again later.',
      )
    }

    const payoutProvider = isPaystackConfigured() ? 'paystack' : 'squad'
    const freeUsedToday = await sumUnderFreeBankVolumeToday(
      db,
      liveId,
      settings.squad_fee_rules.free_under_naira,
    )
    let quote: ReturnType<typeof quoteWithdrawBu>
    try {
      quote = quoteWithdrawBu(body.bu ?? body.amount ?? 0, {
        provider: payoutProvider,
        freeUsedToday,
        squadRules: settings.squad_fee_rules,
      })
    } catch (error) {
      if (error instanceof WalletAmountError) {
        throw new ApiError(400, error.code, error.message)
      }
      throw error
    }

    let accountName = body.account_name?.trim() || ''
    let recipientReady: Awaited<ReturnType<typeof createPayoutRecipient>> | null = null
    if (isPaystackConfigured()) {
      try {
        if (!accountName) {
          const resolved = await resolveNuban(body.account_number, bankCode)
          accountName = resolved.account_name
        }
        recipientReady = await createPayoutRecipient({
          bank_code: bankCode,
          bank_name: bankName,
          account_number: body.account_number,
          account_name: accountName,
        })
        accountName = recipientReady.accountName || accountName
      } catch (error) {
        throw new ApiError(400, 'BANK_INVALID', paystackPayoutMessage(error))
      }
    }
    if (!accountName) {
      throw new ApiError(400, 'ACCOUNT_NAME_REQUIRED', 'Could not resolve the bank account name.')
    }

    const remark = body.remark?.trim() || ''
    const meta = {
      bu: quote.bu,
      naira: quote.naira,
      bank_naira: quote.bankNaira,
      paystack_transfer_fee: quote.paystackFee,
      stamp_fee: quote.stampFee,
      platform_fee: quote.platformFee,
      total_debit: quote.totalDebit,
      free_quota_applied: quote.freeQuotaApplied,
      fee_provider: quote.provider,
      fee_absorbed: quote.freeQuotaApplied,
      value_rate: getBuNairaValue(),
      bank_name: bankName,
      bank_code: bankCode,
      account_number_last4: body.account_number.slice(-4),
      account_name: accountName,
      remark: remark || null,
      kind: 'bank_send',
    }

    // Send the bank amount first, then the charge. Refuse before either debit when both do not fit.
    const sentDescription = remark ? `Sent to ${bankName} · ${remark}` : `Sent to ${bankName}`
    const chargeNaira = roundMoney(quote.totalDebit - quote.bankNaira)
    await debitFaceThenCharge(db, {
      userId: liveId,
      faceNaira: quote.bankNaira,
      chargeNaira,
      type: 'withdrawal',
      faceDescription: sentDescription,
      chargeDescription: bankSendChargeDescription(quote),
      metadata: {
        ...meta,
        stamp_fee: quote.stampFee,
        partner_fee: quote.paystackFee,
        platform_fee: quote.platformFee,
        free_quota_applied: quote.freeQuotaApplied,
      },
    })

    const id = randomUUID()
    const queuedStatus = automatic ? 'approved' : 'pending'
    let row: Record<string, unknown>
    try {
      row = await insertWithdrawalRow(db, {
        id,
        user_id: liveId,
        bu: quote.bu,
        // Face amount only — this is what arrives in the bank. Fees are on the wallet debit.
        naira: quote.bankNaira,
        bank_name: bankName,
        bank_code: recipientReady?.bankCode ?? bankCode,
        account_number: body.account_number,
        account_name: recipientReady?.accountName || accountName,
        paystack_recipient: recipientReady?.recipient.recipient_code ?? null,
        status: queuedStatus,
        mode: settings.withdrawal_mode,
        reviewed_at: automatic ? new Date().toISOString() : null,
      })
    } catch (error) {
      await creditFaceThenCharge(db, {
        userId: liveId,
        faceNaira: quote.bankNaira,
        chargeNaira: roundMoney(quote.totalDebit - quote.bankNaira),
        faceDescription: 'Bank send rolled back',
        metadata: { ...meta, reason: 'insert_failed' },
      }).catch(() => undefined)
      throw new ApiError(500, 'WITHDRAW_FAILED', error instanceof Error ? error.message : 'Could not save bank send')
    }

    async function maybeLogPosBankSale() {
      const rawVendor = body.pos_vendor_user_id?.trim()
      if (!rawVendor) return
      const vendorId = (await ensureLiveRecipientById(rawVendor).catch(() => null)) || rawVendor
      await recordBusinessPosBankSale({
        vendorUserId: vendorId,
        guestUserId: liveId,
        amountNaira: quote.bankNaira,
        withdrawalId: id,
        remark: remark || null,
      }).catch(() => null)
    }

    if (!automatic) {
      await maybeLogPosBankSale()
      return successResponse(
        {
          ...guestRow(row),
          bank_naira: quote.bankNaira,
          total_debit: quote.totalDebit,
          remark: remark || null,
          invoice_number: id,
        },
        'Sent for Super Admin approval',
      )
    }

    try {
      const payout = await sendWithdrawalPayout(row, db)
      await setBankSendMaintenanceActive(false).catch(() => undefined)
      await maybeLogPosBankSale()
      const paidRow = { ...row, status: payout.status, paid_at: payout.status === 'paid' ? new Date().toISOString() : null }
      return successResponse(
        {
          ...guestRow(paidRow),
          bank_naira: quote.bankNaira,
          total_debit: quote.totalDebit,
          paystack_reference: payout.reference,
          remark: remark || null,
          invoice_number: id,
          bank_send_maintenance: false,
        },
        payout.status === 'paid' ? 'Sent to bank' : 'Send submitted to bank',
      )
    } catch (error) {
      const mapped = paystackPayoutMessage(error)
      const maintenanceHit = mapped === 'BANK_SEND_MAINTENANCE' || isBankSendMaintenanceError(mapped)
      if (maintenanceHit) {
        await setBankSendMaintenanceActive(true).catch(() => undefined)
      }
      const message = guestPayoutFailureMessage(mapped, accountName)
      try {
        await creditFaceThenCharge(db, {
          userId: liveId,
          faceNaira: quote.bankNaira,
          chargeNaira: roundMoney(quote.totalDebit - quote.bankNaira),
          faceDescription: 'Bank send refunded after payout failed',
          metadata: { ...meta, withdrawal_id: id, reason: mapped },
        })
        await markWithdrawalFailed(id, mapped, db, 'failed')
      } catch (refundError) {
        await markWithdrawalFailed(
          id,
          `${mapped} Refund also failed: ${refundError instanceof Error ? refundError.message : 'unknown'}`,
          db,
        )
        throw new ApiError(
          502,
          maintenanceHit ? 'BANK_SEND_MAINTENANCE' : 'PAYOUT_FAILED',
          `${message} Your ɃU may be held — contact support if it does not return.`,
        )
      }
      throw new ApiError(502, maintenanceHit ? 'BANK_SEND_MAINTENANCE' : 'PAYOUT_FAILED', message)
    }
  } catch (error) {
    return handleRouteError(error)
  }
}
