import type { VtuNetworkId } from '@/lib/vtu/networks'
import type { VtuDataPlan, VtuProductKind } from '@/lib/vtu/catalog'

const AIRTIME_SERVICE: Record<VtuNetworkId, string> = {
  mtn: 'mtn',
  airtel: 'airtel',
  glo: 'glo',
  '9mobile': 'etisalat',
}

const DATA_SERVICE: Record<VtuNetworkId, string> = {
  mtn: 'mtn-data',
  airtel: 'airtel-data',
  glo: 'glo-data',
  '9mobile': 'etisalat-data',
}

export type VtpassPayResult = {
  ok: boolean
  pending: boolean
  code: string
  requestId: string
  transactionId: string | null
  status: string | null
  message: string
  token: string | null
  units: string | null
  customerName: string | null
  raw: unknown
}

export type VtpassMeterVerifyResult = {
  ok: boolean
  code: string
  message: string
  customerName: string | null
  address: string | null
  meterNumber: string | null
  meterType: string | null
  canVend: boolean
  raw: unknown
}

function baseUrl() {
  const raw = (process.env.VTU_API_URL || 'https://sandbox.vtpass.com/api').trim().replace(/\/+$/, '')
  return raw.endsWith('/api') ? raw : `${raw}/api`
}

function apiKey() {
  return process.env.VTU_API_KEY?.trim() || ''
}

function publicKey() {
  return process.env.VTU_PUBLIC_KEY?.trim() || ''
}

function secretKey() {
  return process.env.VTU_SECRET_KEY?.trim() || ''
}

export function isVtpassConfigured() {
  return Boolean(apiKey() && secretKey() && baseUrl())
}

/** VTpass request_id: YYYYMMDDHHmm… in Africa/Lagos. */
export function makeVtpassRequestId(suffix = '') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '00'
  const prefix = `${get('year')}${get('month')}${get('day')}${get('hour')}${get('minute')}`
  const tail = (suffix || crypto.randomUUID().replace(/-/g, '')).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)
  return `${prefix}${tail || Date.now().toString(36)}`
}

function postHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'api-key': apiKey(),
    'secret-key': secretKey(),
  }
}

function getHeaders(): HeadersInit {
  return {
    'api-key': apiKey(),
    'public-key': publicKey() || secretKey(),
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function firstNonEmpty(...values: unknown[]): string | null {
  for (const value of values) {
    const text = value == null ? '' : String(value).trim()
    if (text) return text
  }
  return null
}

function parsePayResponse(raw: unknown, requestId: string): VtpassPayResult {
  // Live auth failures sometimes return a bare JSON string: "Invalid Credentials."
  if (typeof raw === 'string') {
    const message = raw.trim() || 'VTpass rejected the request.'
    const code = /invalid credentials/i.test(message) ? '087' : ''
    console.error('vtpass pay failed', { code, message, requestId, raw })
    return {
      ok: false,
      pending: false,
      code,
      requestId,
      transactionId: null,
      status: null,
      message:
        code === '087'
          ? 'VTpass rejected the API keys (INVALID CREDENTIALS). Copy live api-key, public-key, and secret-key from VTpass → Account → API Keys into .env.local, then restart the server.'
          : message,
      token: null,
      units: null,
      customerName: null,
      raw,
    }
  }

  const body = asRecord(raw) ?? {}
  // Some VTpass responses put the result only in response_description ("000").
  const content = asRecord(body.content)
  const tx = asRecord(content?.transactions) ?? asRecord(content)
  const status = tx ? String(tx.status ?? '') : null
  const transactionId = tx?.transactionId != null ? String(tx.transactionId) : null
  const responseDescription = firstNonEmpty(body.response_description, body.message, content?.error, body.error, status)
  const code = firstNonEmpty(body.code, responseDescription) || ''
  let message =
    firstNonEmpty(
      body.response_description,
      body.message,
      content?.error,
      body.error,
      status,
      code && code !== '000' ? `VTpass error ${code}` : null,
    ) || 'VTpass did not return a clear status. Check wallet balance, product whitelist, and API keys.'
  if (code === '087' || /invalid credentials/i.test(message)) {
    message =
      'VTpass rejected the API keys (INVALID CREDENTIALS). Copy live api-key, public-key, and secret-key from VTpass → Account → API Keys into .env.local, then restart the server.'
  }
  const ok = code === '000' || /^successful$/i.test(String(body.response_description ?? ''))
  const pending = code === '099' || /pending/i.test(status || '') || /pending/i.test(message)
  const tokenRaw = body.token ?? body.purchased_code ?? tx?.extras
  const token = tokenRaw != null && String(tokenRaw).trim() ? String(tokenRaw).replace(/^Token\s*:\s*/i, '').trim() : null
  const units = body.units != null ? String(body.units) : null
  const customerName = body.customerName != null ? String(body.customerName) : null
  if (!ok) {
    console.error('vtpass pay failed', { code, message, status, requestId, raw })
  }
  return {
    ok,
    pending: !ok && pending,
    code,
    requestId: String(body.requestId ?? requestId),
    transactionId,
    status,
    message,
    token,
    units,
    customerName,
    raw,
  }
}

export async function vtpassPayAirtime(input: {
  network: VtuNetworkId
  phone: string
  amount: number
  requestId?: string
}): Promise<VtpassPayResult> {
  const requestId = input.requestId || makeVtpassRequestId('air')
  const res = await fetch(`${baseUrl()}/pay`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify({
      request_id: requestId,
      serviceID: AIRTIME_SERVICE[input.network],
      amount: input.amount,
      phone: input.phone,
    }),
  })
  const raw = await res.json().catch(() => ({
    message: `VTpass HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}`,
  }))
  if (!res.ok && asRecord(raw) && !asRecord(raw)?.code && !asRecord(raw)?.response_description) {
    return parsePayResponse(
      { ...asRecord(raw), message: asRecord(raw)?.message || `VTpass HTTP ${res.status}` },
      requestId,
    )
  }
  return parsePayResponse(raw, requestId)
}

export async function vtpassPayData(input: {
  network: VtuNetworkId
  phone: string
  variationCode: string
  amount?: number
  requestId?: string
}): Promise<VtpassPayResult> {
  const requestId = input.requestId || makeVtpassRequestId('data')
  const payload: Record<string, unknown> = {
    request_id: requestId,
    serviceID: DATA_SERVICE[input.network],
    billersCode: input.phone,
    variation_code: input.variationCode,
    phone: input.phone,
  }
  if (input.amount != null) payload.amount = input.amount
  const res = await fetch(`${baseUrl()}/pay`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify(payload),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  return parsePayResponse(raw, requestId)
}

type Variation = {
  variation_code: string
  name: string
  variation_amount: string
}

export async function vtpassDataPlans(network: VtuNetworkId): Promise<VtuDataPlan[]> {
  if (!isVtpassConfigured()) return []
  const serviceID = DATA_SERVICE[network]
  const res = await fetch(`${baseUrl()}/service-variations?serviceID=${encodeURIComponent(serviceID)}`, {
    method: 'GET',
    headers: getHeaders(),
    cache: 'no-store',
  })
  const raw = await res.json().catch(() => null)
  const body = asRecord(raw)
  const content = asRecord(body?.content)
  const variations = Array.isArray(content?.variations) ? (content!.variations as Variation[]) : []
  const seen = new Set<string>()
  const plans: Array<VtuDataPlan & { variationCode: string }> = []
  for (const v of variations) {
    const naira = Math.round(Number(v.variation_amount) || 0)
    const variationCode = String(v.variation_code || '').trim()
    if (!variationCode || naira < 1) continue
    if (seen.has(variationCode)) continue
    seen.add(variationCode)
    const name = String(v.name || variationCode)
    plans.push({
      id: variationCode,
      kind: 'data',
      network,
      naira,
      dataLabel: name,
      validity: '',
      label: name,
      variationCode,
    })
    if (plans.length >= 60) break
  }
  return plans
}

/** VTpass prepaid wallet balance (what purchases are paid from). */
const BALANCE_TTL_MS = 60_000
let balanceCache: { naira: number; at: number } | null = null

export async function vtpassBalance(): Promise<{ naira: number | null; error: string | null }> {
  if (!isVtpassConfigured()) return { naira: null, error: 'VTpass is not configured' }
  if (balanceCache && Date.now() - balanceCache.at < BALANCE_TTL_MS) {
    return { naira: balanceCache.naira, error: null }
  }
  try {
    const res = await fetch(`${baseUrl()}/balance`, { method: 'GET', headers: getHeaders(), cache: 'no-store' })
    const raw = await res.json().catch(() => null)
    const body = asRecord(raw)
    const contents = asRecord(body?.contents) ?? asRecord(body?.content)
    const value = Number(contents?.balance ?? body?.balance)
    if (Number.isFinite(value)) {
      balanceCache = { naira: value, at: Date.now() }
      return { naira: value, error: null }
    }
    const message = firstNonEmpty(body?.response_description, body?.message, typeof raw === 'string' ? raw : null)
    return { naira: null, error: message || `VTpass balance unavailable (HTTP ${res.status})` }
  } catch (error) {
    return { naira: null, error: error instanceof Error ? error.message : 'VTpass balance unavailable' }
  }
}

export function vtpassServiceId(kind: VtuProductKind, network: VtuNetworkId) {
  return kind === 'airtime' ? AIRTIME_SERVICE[network] : DATA_SERVICE[network]
}

export async function vtpassVerifyMeter(input: {
  serviceID: string
  meterNumber: string
  meterType?: 'prepaid' | 'postpaid'
}): Promise<VtpassMeterVerifyResult> {
  const payload: Record<string, unknown> = {
    serviceID: input.serviceID,
    billersCode: input.meterNumber,
  }
  if (input.meterType) payload.type = input.meterType
  const res = await fetch(`${baseUrl()}/merchant-verify`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify(payload),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  const body = asRecord(raw) ?? {}
  const content = asRecord(body.content) ?? {}
  const code = String(body.code ?? '').trim()
  const ok = code === '000' && content.WrongBillersCode !== true
  return {
    ok,
    code,
    message: String(body.response_description ?? body.message ?? (ok ? 'Verified' : 'Could not verify meter')),
    customerName: content.Customer_Name != null ? String(content.Customer_Name) : null,
    address: content.Address != null ? String(content.Address) : null,
    meterNumber: content.Meter_Number != null ? String(content.Meter_Number) : input.meterNumber,
    meterType: content.Meter_Type != null ? String(content.Meter_Type) : input.meterType ?? null,
    canVend: String(content.Can_Vend ?? 'yes').toLowerCase() !== 'no',
    raw,
  }
}

export async function vtpassPayElectricity(input: {
  serviceID: string
  meterNumber: string
  meterType: 'prepaid' | 'postpaid'
  amount: number
  phone: string
  requestId?: string
}): Promise<VtpassPayResult> {
  const requestId = input.requestId || makeVtpassRequestId('elec')
  const res = await fetch(`${baseUrl()}/pay`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify({
      request_id: requestId,
      serviceID: input.serviceID,
      billersCode: input.meterNumber,
      variation_code: input.meterType,
      amount: input.amount,
      phone: input.phone,
    }),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  return parsePayResponse(raw, requestId)
}

export async function vtpassTvBouquets(serviceID: string): Promise<
  Array<{ id: string; name: string; naira: number; variationCode: string }>
> {
  if (!isVtpassConfigured()) return []
  const res = await fetch(`${baseUrl()}/service-variations?serviceID=${encodeURIComponent(serviceID)}`, {
    method: 'GET',
    headers: getHeaders(),
    cache: 'no-store',
  })
  const raw = await res.json().catch(() => null)
  const body = asRecord(raw)
  const content = asRecord(body?.content)
  const variations = Array.isArray(content?.variations) ? (content!.variations as Variation[]) : []
  return variations
    .map((v) => {
      const naira = Math.round(Number(v.variation_amount) || 0)
      if (!v.variation_code || naira < 1) return null
      const name = String(v.name || v.variation_code)
      return {
        id: v.variation_code,
        name,
        naira,
        variationCode: v.variation_code,
      }
    })
    .filter((row): row is { id: string; name: string; naira: number; variationCode: string } => Boolean(row))
    .slice(0, 60)
}

export async function vtpassPayTv(input: {
  serviceID: string
  smartcard: string
  variationCode: string
  amount?: number
  phone: string
  subscriptionType?: 'change' | 'renew'
  quantity?: number
  requestId?: string
}): Promise<VtpassPayResult> {
  const requestId = input.requestId || makeVtpassRequestId('tv')
  const payload: Record<string, unknown> = {
    request_id: requestId,
    serviceID: input.serviceID,
    billersCode: input.smartcard,
    variation_code: input.variationCode,
    phone: input.phone,
  }
  if (input.amount != null) payload.amount = input.amount
  if (input.subscriptionType) {
    payload.subscription_type = input.subscriptionType
    payload.quantity = input.quantity ?? 1
  }
  const res = await fetch(`${baseUrl()}/pay`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify(payload),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  return parsePayResponse(raw, requestId)
}

export type VtpassSmileVerifyResult = {
  ok: boolean
  code: string
  message: string
  customerName: string | null
  accounts: Array<{ accountId: string; friendlyName: string }>
  raw: unknown
}

export async function vtpassVerifySmileEmail(email: string): Promise<VtpassSmileVerifyResult> {
  const res = await fetch(`${baseUrl()}/merchant-verify/smile/email`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify({
      serviceID: 'smile-direct',
      billersCode: email.trim(),
    }),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  const body = asRecord(raw) ?? {}
  const content = asRecord(body.content) ?? {}
  const code = String(body.code ?? '').trim()
  const list = asRecord(content.AccountList)
  const accountsRaw = Array.isArray(list?.Account) ? list!.Account : Array.isArray(content.Account) ? content.Account : []
  const accounts = (accountsRaw as Array<Record<string, unknown>>)
    .map((a) => ({
      accountId: String(a.AccountId ?? a.accountId ?? ''),
      friendlyName: String(a.FriendlyName ?? a.friendlyName ?? a.AccountId ?? ''),
    }))
    .filter((a) => a.accountId)
  const hasError = content.error != null && String(content.error).trim().length > 0
  const ok = code === '000' && !hasError && accounts.length > 0
  return {
    ok,
    code,
    message: String(
      content.error ?? body.response_description ?? body.message ?? (ok ? 'Verified' : 'Could not verify Smile email'),
    ),
    customerName: content.Customer_Name != null ? String(content.Customer_Name) : null,
    accounts,
    raw,
  }
}

export async function vtpassSmilePlans() {
  return vtpassTvBouquets('smile-direct')
}

export async function vtpassPaySmile(input: {
  accountId: string
  variationCode: string
  amount?: number
  phone: string
  requestId?: string
}): Promise<VtpassPayResult> {
  const requestId = input.requestId || makeVtpassRequestId('smile')
  const payload: Record<string, unknown> = {
    request_id: requestId,
    serviceID: 'smile-direct',
    billersCode: input.accountId,
    variation_code: input.variationCode,
    phone: input.phone,
  }
  if (input.amount != null) payload.amount = input.amount
  const res = await fetch(`${baseUrl()}/pay`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify(payload),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  return parsePayResponse(raw, requestId)
}

export async function vtpassVerifySmsclone(username: string): Promise<VtpassMeterVerifyResult> {
  return vtpassVerifyMeter({
    serviceID: 'smsclone',
    meterNumber: username.trim(),
  })
}

export async function vtpassPaySmsclone(input: {
  username: string
  amount: number
  phone: string
  requestId?: string
}): Promise<VtpassPayResult> {
  const requestId = input.requestId || makeVtpassRequestId('sms')
  const res = await fetch(`${baseUrl()}/pay`, {
    method: 'POST',
    headers: postHeaders(),
    body: JSON.stringify({
      request_id: requestId,
      serviceID: 'smsclone',
      billersCode: input.username.trim(),
      amount: input.amount,
      phone: input.phone,
    }),
  })
  const raw = await res.json().catch(() => ({ message: `HTTP ${res.status}` }))
  return parsePayResponse(raw, requestId)
}
