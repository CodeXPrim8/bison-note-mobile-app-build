import { ApiError } from '@/lib/api/errors'
import { vtuDebitNaira } from '@/lib/bu-rate'
import { createDataClient } from '@/lib/supabase/data'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { moveLiveWallet } from '@/lib/wallet/move'
import { reverseFailedDebit } from '@/lib/wallet/reverse'
import { findElectricityDisco, type ElectricityDiscoId, type ElectricityMeterType } from '@/lib/vtu/electricity'
import { isVtuProviderConfigured } from '@/lib/vtu/provider'
import { isVtpassConfigured, makeVtpassRequestId, vtpassPayElectricity, vtpassVerifyMeter } from '@/lib/vtu/vtpass'
import { creditVtuCashback } from '@/lib/vtu/cashback'
import { markVtuDelivered } from '@/lib/vtu/fulfillment'
import { localPhoneFromInput } from '@/lib/vtu/networks'

export async function verifyElectricityMeter(input: {
  discoId: ElectricityDiscoId
  meterNumber: string
  meterType: ElectricityMeterType
}) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'Electricity payments are not connected yet.')
  }
  const disco = findElectricityDisco(input.discoId)
  if (!disco) throw new ApiError(400, 'INVALID_DISCO', 'Choose a valid electricity company.')
  const meter = String(input.meterNumber || '').replace(/\D/g, '')
  if (meter.length < 8 || meter.length > 20) {
    throw new ApiError(400, 'INVALID_METER', 'Enter a valid meter number.')
  }
  const verified = await vtpassVerifyMeter({
    serviceID: disco.id,
    meterNumber: meter,
    meterType: input.meterType,
  })
  if (!verified.ok) {
    throw new ApiError(400, 'METER_VERIFY_FAILED', verified.message || 'Could not verify this meter number.')
  }
  return {
    disco,
    meterNumber: verified.meterNumber || meter,
    meterType: input.meterType,
    customerName: verified.customerName,
    address: verified.address,
    canVend: verified.canVend,
  }
}

export async function purchaseElectricity(input: {
  userId: string
  discoId: ElectricityDiscoId
  meterNumber: string
  meterType: ElectricityMeterType
  amountNaira: number
  phone: string
  customerName?: string | null
  claimCashback?: boolean
}) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'Electricity payments are not connected yet. Your ɃU was not charged.')
  }
  const disco = findElectricityDisco(input.discoId)
  if (!disco) throw new ApiError(400, 'INVALID_DISCO', 'Choose a valid electricity company.')

  const meter = String(input.meterNumber || '').replace(/\D/g, '')
  if (meter.length < 8 || meter.length > 20) {
    throw new ApiError(400, 'INVALID_METER', 'Enter a valid meter number.')
  }
  const amount = Math.round(Number(input.amountNaira) || 0)
  if (amount < 1000 || amount > 100000) {
    throw new ApiError(400, 'INVALID_AMOUNT', 'Enter an amount between ₦1,000 and ₦100,000.')
  }
  const phone = localPhoneFromInput(input.phone)
  if (!phone) {
    throw new ApiError(400, 'INVALID_PHONE', 'Enter a valid Nigerian mobile number for the receipt.')
  }

  const verified = await vtpassVerifyMeter({
    serviceID: disco.id,
    meterNumber: meter,
    meterType: input.meterType,
  })
  if (!verified.ok) {
    throw new ApiError(400, 'METER_VERIFY_FAILED', verified.message || 'Could not verify this meter number.')
  }
  if (!verified.canVend) {
    throw new ApiError(400, 'METER_CANNOT_VEND', 'This meter cannot accept a purchase right now.')
  }

  const reference = makeVtpassRequestId('elec')
  const db = tryCreateAdminClient() ?? createDataClient()
  const priced = vtuDebitNaira(amount)
  const customerName = input.customerName || verified.customerName
  const description = `Electricity ${disco.short} · ${meter}`

  const metadata: Record<string, unknown> = {
    kind: 'electricity',
    disco: disco.id,
    disco_name: disco.name,
    meter_number: meter,
    meter_type: input.meterType,
    phone,
    customer_name: customerName,
    address: verified.address,
    naira: amount,
    face_naira: priced.face,
    debit_naira: priced.debit,
    fee_naira: priced.fee,
    reference,
    move_id: reference,
    provider: 'vtpass',
    fulfillment: 'queued' as const,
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

    const pay = await vtpassPayElectricity({
      serviceID: disco.id,
      meterNumber: meter,
      meterType: input.meterType,
      amount: priced.face,
      phone,
      requestId: reference,
    })

    if (pay.ok) {
      await markVtuDelivered(db, { userId: input.userId, reference, pay })
      const cashbackBu = input.claimCashback
        ? await creditVtuCashback(db, {
            userId: input.userId,
            faceNaira: priced.face,
            reference,
            kind: 'electricity',
            label: `${disco.short} Power`,
          })
        : 0

      return {
        label: `${disco.short} · ₦${amount.toLocaleString('en-NG')}`,
        disco: disco.id,
        disco_name: disco.name,
        meter_number: meter,
        meter_type: input.meterType,
        phone,
        customer_name: customerName,
        naira: priced.face,
        bu: priced.debit,
        cashback_bu: cashbackBu,
        reference: pay.requestId || reference,
        provider_status: pay.status || 'delivered',
        transaction_id: pay.transactionId,
        token: pay.token,
        units: pay.units,
      }
    }

    if (pay.pending) {
      throw new ApiError(
        502,
        'VTU_PENDING',
        'Electricity payment is still pending. Your ɃU was returned — try again in a moment.',
      )
    }

    throw new ApiError(
      502,
      'VTU_FULFILLMENT_FAILED',
      pay.message || 'Electricity payment failed. Your ɃU was returned automatically.',
    )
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
    throw new ApiError(502, 'VTU_FULFILLMENT_FAILED', 'Electricity payment failed. Your ɃU was returned automatically.')
  }
}
