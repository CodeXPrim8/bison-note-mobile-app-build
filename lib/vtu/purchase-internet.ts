import { ApiError } from '@/lib/api/errors'
import { vtuDebitNaira } from '@/lib/bu-rate'
import { createDataClient } from '@/lib/supabase/data'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { moveLiveWallet } from '@/lib/wallet/move'
import { reverseFailedDebit } from '@/lib/wallet/reverse'
import { findInternetProvider } from '@/lib/vtu/internet'
import { isVtuProviderConfigured } from '@/lib/vtu/provider'
import { localPhoneFromInput } from '@/lib/vtu/networks'
import { markVtuDelivered } from '@/lib/vtu/fulfillment'
import {
  isVtpassConfigured,
  makeVtpassRequestId,
  vtpassPaySmile,
  vtpassPaySmsclone,
  vtpassSmilePlans,
  vtpassVerifySmileEmail,
  vtpassVerifySmsclone,
} from '@/lib/vtu/vtpass'

export async function verifySmile(email: string) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'Smile payments are not connected yet.')
  }
  const verified = await vtpassVerifySmileEmail(email)
  if (!verified.ok) {
    throw new ApiError(400, 'SMILE_VERIFY_FAILED', verified.message || 'Could not verify this Smile email.')
  }
  const plans = await vtpassSmilePlans()
  return {
    customerName: verified.customerName,
    accounts: verified.accounts,
    plans,
  }
}

export async function verifySmsclone(username: string) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'SMSclone payments are not connected yet.')
  }
  const user = String(username || '').trim()
  if (user.length < 2) throw new ApiError(400, 'INVALID_USERNAME', 'Enter your SMSclone username or email.')
  const verified = await vtpassVerifySmsclone(user)
  // Sandbox often returns unreachable; still allow amount entry if verify soft-fails with known codes.
  if (!verified.ok && verified.code !== '030') {
    throw new ApiError(400, 'SMSCLONE_VERIFY_FAILED', verified.message || 'Could not verify SMSclone account.')
  }
  return {
    username: user,
    customerName: verified.customerName,
    soft: !verified.ok,
    message: verified.ok ? null : verified.message,
  }
}

export async function purchaseSmile(input: {
  userId: string
  email: string
  accountId: string
  variationCode: string
  phone: string
  customerName?: string | null
}) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'Smile payments are not connected yet. Your ɃU was not charged.')
  }
  const provider = findInternetProvider('smile-direct')!
  const phone = localPhoneFromInput(input.phone)
  if (!phone) throw new ApiError(400, 'INVALID_PHONE', 'Enter a valid Nigerian mobile number for the receipt.')
  const accountId = String(input.accountId || '').replace(/\D/g, '')
  if (accountId.length < 8) throw new ApiError(400, 'INVALID_ACCOUNT', 'Choose a valid Smile account.')

  const plans = await vtpassSmilePlans()
  const plan = plans.find((p) => p.id === input.variationCode || p.variationCode === input.variationCode)
  if (!plan) throw new ApiError(400, 'INVALID_PLAN', 'Choose a valid Smile package.')

  const reference = makeVtpassRequestId('smile')
  const db = tryCreateAdminClient() ?? createDataClient()
  const priced = vtuDebitNaira(plan.naira)
  const description = `Internet Smile · ${plan.name}`

  const metadata: Record<string, unknown> = {
    kind: 'internet',
    provider: provider.id,
    email: input.email,
    account_id: accountId,
    variation_code: plan.variationCode,
    plan: plan.name,
    phone,
    customer_name: input.customerName ?? null,
    naira: plan.naira,
    face_naira: priced.face,
    debit_naira: priced.debit,
    fee_naira: priced.fee,
    reference,
    move_id: reference,
    fulfillment: 'queued' as const,
    vtpass_provider: 'vtpass',
  }

  let debited = false
  try {
    await moveLiveWallet(db, {
      userId: input.userId,
      naira: priced.debit,
      direction: 'debit',
      type: 'purchase',
      description,
      metadata,
    })
    debited = true

    const pay = await vtpassPaySmile({
      accountId,
      variationCode: plan.variationCode,
      amount: priced.face,
      phone,
      requestId: reference,
    })

    if (pay.ok) {
      await markVtuDelivered(db, { userId: input.userId, reference, pay })
      return {
        label: `Smile · ${plan.name}`,
        provider: provider.id,
        account_id: accountId,
        plan: plan.name,
        phone,
        naira: priced.face,
        bu: priced.debit,
        reference: pay.requestId || reference,
        provider_status: pay.status || 'delivered',
        transaction_id: pay.transactionId,
      }
    }
    if (pay.pending) {
      throw new ApiError(502, 'VTU_PENDING', 'Smile payment is still pending. Your ɃU was returned — try again.')
    }
    throw new ApiError(502, 'VTU_FULFILLMENT_FAILED', pay.message || 'Smile payment failed. Your ɃU was returned.')
  } catch (error) {
    if (debited) {
      await reverseFailedDebit(db, {
        userId: input.userId,
        originalReference: reference,
        naira: priced.debit,
        reason: 'fulfillment failed',
        originalDescription: description,
      })
    }
    if (error instanceof ApiError) throw error
    throw new ApiError(502, 'VTU_FULFILLMENT_FAILED', 'Smile payment failed. Your ɃU was returned automatically.')
  }
}

export async function purchaseSmsclone(input: {
  userId: string
  username: string
  amountNaira: number
  phone: string
}) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'SMSclone payments are not connected yet. Your ɃU was not charged.')
  }
  const provider = findInternetProvider('smsclone')!
  const username = String(input.username || '').trim()
  if (username.length < 2) throw new ApiError(400, 'INVALID_USERNAME', 'Enter your SMSclone username or email.')
  const amount = Math.round(Number(input.amountNaira) || 0)
  if (amount < 50 || amount > 1000000) {
    throw new ApiError(400, 'INVALID_AMOUNT', 'Enter an amount between ₦50 and ₦1,000,000.')
  }
  const phone = localPhoneFromInput(input.phone)
  if (!phone) throw new ApiError(400, 'INVALID_PHONE', 'Enter a valid Nigerian mobile number for the receipt.')

  const reference = makeVtpassRequestId('sms')
  const db = tryCreateAdminClient() ?? createDataClient()
  const priced = vtuDebitNaira(amount)
  const description = `SMSclone · ₦${amount.toLocaleString('en-NG')}`

  const metadata: Record<string, unknown> = {
    kind: 'smsclone',
    provider: provider.id,
    username,
    phone,
    naira: amount,
    face_naira: priced.face,
    debit_naira: priced.debit,
    fee_naira: priced.fee,
    reference,
    move_id: reference,
    fulfillment: 'queued' as const,
    vtpass_provider: 'vtpass',
  }

  let debited = false
  try {
    await moveLiveWallet(db, {
      userId: input.userId,
      naira: priced.debit,
      direction: 'debit',
      type: 'purchase',
      description,
      metadata,
    })
    debited = true

    const pay = await vtpassPaySmsclone({
      username,
      amount: priced.face,
      phone,
      requestId: reference,
    })

    if (pay.ok) {
      await markVtuDelivered(db, { userId: input.userId, reference, pay })
      return {
        label: `SMSclone · ₦${amount.toLocaleString('en-NG')}`,
        provider: provider.id,
        username,
        phone,
        naira: priced.face,
        bu: priced.debit,
        reference: pay.requestId || reference,
        provider_status: pay.status || 'delivered',
        transaction_id: pay.transactionId,
      }
    }
    if (pay.code === '028') {
      throw new ApiError(
        503,
        'PRODUCT_NOT_WHITELISTED',
        'SMSclone is not enabled on this VTpass account yet. Whitelist the product in VTpass, then try again. Your ɃU was returned.',
      )
    }
    if (pay.pending) {
      throw new ApiError(502, 'VTU_PENDING', 'SMSclone payment is still pending. Your ɃU was returned — try again.')
    }
    throw new ApiError(502, 'VTU_FULFILLMENT_FAILED', pay.message || 'SMSclone payment failed. Your ɃU was returned.')
  } catch (error) {
    if (debited) {
      await reverseFailedDebit(db, {
        userId: input.userId,
        originalReference: reference,
        naira: priced.debit,
        reason: 'fulfillment failed',
        originalDescription: description,
      })
    }
    if (error instanceof ApiError) throw error
    throw new ApiError(502, 'VTU_FULFILLMENT_FAILED', 'SMSclone payment failed. Your ɃU was returned automatically.')
  }
}
