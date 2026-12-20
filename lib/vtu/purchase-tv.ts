import { ApiError } from '@/lib/api/errors'
import { vtuDebitNaira } from '@/lib/bu-rate'
import { createDataClient } from '@/lib/supabase/data'
import { tryCreateAdminClient } from '@/lib/supabase/admin'
import { moveLiveWallet } from '@/lib/wallet/move'
import { reverseFailedDebit } from '@/lib/wallet/reverse'
import { findTvProvider, type TvProviderId } from '@/lib/vtu/tv'
import { isVtuProviderConfigured } from '@/lib/vtu/provider'
import {
  isVtpassConfigured,
  makeVtpassRequestId,
  vtpassPayTv,
  vtpassTvBouquets,
  vtpassVerifyMeter,
} from '@/lib/vtu/vtpass'
import { localPhoneFromInput } from '@/lib/vtu/networks'
import { markVtuDelivered } from '@/lib/vtu/fulfillment'

export async function listTvBouquets(providerId: TvProviderId) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'TV subscriptions are not connected yet.')
  }
  const provider = findTvProvider(providerId)
  if (!provider) throw new ApiError(400, 'INVALID_TV_PROVIDER', 'Choose a valid TV provider.')
  const bouquets = await vtpassTvBouquets(provider.id)
  return { provider, bouquets }
}

export async function verifyTvSmartcard(input: { providerId: TvProviderId; smartcard: string }) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'TV subscriptions are not connected yet.')
  }
  const provider = findTvProvider(input.providerId)
  if (!provider) throw new ApiError(400, 'INVALID_TV_PROVIDER', 'Choose a valid TV provider.')

  const smartcard = String(input.smartcard || '').replace(/\s+/g, '').trim()
  if (provider.id === 'showmax') {
    const phone = localPhoneFromInput(smartcard)
    if (!phone) throw new ApiError(400, 'INVALID_PHONE', 'Enter a valid Nigerian phone for Showmax.')
  } else if (!/^\d{8,20}$/.test(smartcard)) {
    throw new ApiError(400, 'INVALID_SMARTCARD', 'Enter a valid smartcard number.')
  }

  // Showmax sandbox often skips clean verify; still attempt for cable brands.
  if (provider.id === 'showmax') {
    return {
      provider,
      smartcard: localPhoneFromInput(smartcard) || smartcard,
      customerName: null as string | null,
      currentBouquet: null as string | null,
    }
  }

  const verified = await vtpassVerifyMeter({
    serviceID: provider.id,
    meterNumber: smartcard,
  })
  if (!verified.ok) {
    throw new ApiError(400, 'SMARTCARD_VERIFY_FAILED', verified.message || 'Could not verify this smartcard.')
  }
  const content = (verified.raw as { content?: Record<string, unknown> } | null)?.content
  const currentBouquet =
    content?.Current_Bouquet != null
      ? String(content.Current_Bouquet)
      : content?.current_bouquet != null
        ? String(content.current_bouquet)
        : null

  return {
    provider,
    smartcard: verified.meterNumber || smartcard,
    customerName: verified.customerName,
    currentBouquet,
  }
}

export async function purchaseTv(input: {
  userId: string
  providerId: TvProviderId
  smartcard: string
  variationCode: string
  phone: string
  customerName?: string | null
}) {
  if (!isVtuProviderConfigured() || !isVtpassConfigured()) {
    throw new ApiError(503, 'VTU_NOT_CONFIGURED', 'TV subscriptions are not connected yet. Your ɃU was not charged.')
  }
  const provider = findTvProvider(input.providerId)
  if (!provider) throw new ApiError(400, 'INVALID_TV_PROVIDER', 'Choose a valid TV provider.')

  const smartcardRaw = String(input.smartcard || '').replace(/\s+/g, '').trim()
  const smartcard =
    provider.id === 'showmax' ? localPhoneFromInput(smartcardRaw) || smartcardRaw : smartcardRaw.replace(/\D/g, '')
  if (provider.id !== 'showmax' && !/^\d{8,20}$/.test(smartcard)) {
    throw new ApiError(400, 'INVALID_SMARTCARD', 'Enter a valid smartcard number.')
  }
  if (provider.id === 'showmax' && !localPhoneFromInput(smartcard)) {
    throw new ApiError(400, 'INVALID_PHONE', 'Enter a valid Nigerian phone for Showmax.')
  }

  const phone = localPhoneFromInput(input.phone)
  if (!phone) throw new ApiError(400, 'INVALID_PHONE', 'Enter a valid Nigerian mobile number for the receipt.')

  const bouquets = await vtpassTvBouquets(provider.id)
  const bouquet = bouquets.find((b) => b.id === input.variationCode || b.variationCode === input.variationCode)
  if (!bouquet) throw new ApiError(400, 'INVALID_BOUQUET', 'Choose a valid subscription package.')

  if (provider.id !== 'showmax') {
    const verified = await vtpassVerifyMeter({ serviceID: provider.id, meterNumber: smartcard })
    if (!verified.ok) {
      throw new ApiError(400, 'SMARTCARD_VERIFY_FAILED', verified.message || 'Could not verify this smartcard.')
    }
  }

  const reference = makeVtpassRequestId('tv')
  const db = tryCreateAdminClient() ?? createDataClient()
  const priced = vtuDebitNaira(bouquet.naira)
  const description = `TV ${provider.short} · ${bouquet.name}`

  const metadata: Record<string, unknown> = {
    kind: 'tv',
    provider: provider.id,
    provider_name: provider.name,
    smartcard,
    variation_code: bouquet.variationCode,
    bouquet: bouquet.name,
    phone,
    customer_name: input.customerName ?? null,
    naira: bouquet.naira,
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

    const pay = await vtpassPayTv({
      serviceID: provider.id,
      smartcard,
      variationCode: bouquet.variationCode,
      amount: priced.face,
      phone,
      subscriptionType: provider.needsSubscriptionType ? 'change' : undefined,
      quantity: provider.needsSubscriptionType ? 1 : undefined,
      requestId: reference,
    })

    if (pay.ok) {
      await markVtuDelivered(db, { userId: input.userId, reference, pay })
      return {
        label: `${provider.short} · ${bouquet.name}`,
        provider: provider.id,
        provider_name: provider.name,
        smartcard,
        bouquet: bouquet.name,
        phone,
        customer_name: input.customerName ?? null,
        naira: priced.face,
        bu: priced.debit,
        reference: pay.requestId || reference,
        provider_status: pay.status || 'delivered',
        transaction_id: pay.transactionId,
      }
    }

    if (pay.pending) {
      throw new ApiError(
        502,
        'VTU_PENDING',
        'TV subscription is still pending. Your ɃU was returned — try again in a moment.',
      )
    }

    throw new ApiError(
      502,
      'VTU_FULFILLMENT_FAILED',
      pay.message || 'TV subscription failed. Your ɃU was returned automatically.',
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
    throw new ApiError(502, 'VTU_FULFILLMENT_FAILED', 'TV subscription failed. Your ɃU was returned automatically.')
  }
}
