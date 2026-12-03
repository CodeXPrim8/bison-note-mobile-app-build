import type { ElectricityDiscoId, ElectricityMeterType } from '@/lib/vtu/electricity'

export const METER_LABEL_PRESETS = [
  'Home',
  'Office',
  "Father's house",
  "Mother's house",
] as const

export type MeterLabelPreset = (typeof METER_LABEL_PRESETS)[number]

export type SavedMeter = {
  id: string
  label: string
  discoId: ElectricityDiscoId
  meterType: ElectricityMeterType
  meterNumber: string
  phone?: string
  updatedAt: number
}

export type PowerHistoryEntry = {
  id: string
  label: string | null
  discoId: ElectricityDiscoId
  discoShort: string
  meterType: ElectricityMeterType
  meterNumber: string
  phone?: string
  amount: number
  token?: string | null
  units?: string | null
  reference: string
  createdAt: number
}

const SAVED_KEY = 'bu_power_meters'
const HISTORY_KEY = 'bu_power_history'

function meterKey(discoId: string, meterNumber: string) {
  return `${discoId}|${String(meterNumber).replace(/\D/g, '')}`
}

function readJsonArray(key: string): unknown[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(key)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // private mode / quota
  }
}

function asSavedMeter(row: unknown): SavedMeter | null {
  if (!row || typeof row !== 'object') return null
  const item = row as Record<string, unknown>
  const meterNumber = String(item.meterNumber ?? '').replace(/\D/g, '')
  const discoId = String(item.discoId ?? '').trim() as ElectricityDiscoId
  const label = String(item.label ?? '').trim()
  const meterType = item.meterType === 'postpaid' ? 'postpaid' : 'prepaid'
  if (!discoId || meterNumber.length < 8 || !label) return null
  return {
    id: String(item.id ?? meterKey(discoId, meterNumber)),
    label,
    discoId,
    meterType,
    meterNumber,
    phone: item.phone ? String(item.phone) : undefined,
    updatedAt: Number(item.updatedAt) || Date.now(),
  }
}

function asHistoryEntry(row: unknown): PowerHistoryEntry | null {
  if (!row || typeof row !== 'object') return null
  const item = row as Record<string, unknown>
  const meterNumber = String(item.meterNumber ?? '').replace(/\D/g, '')
  const discoId = String(item.discoId ?? '').trim() as ElectricityDiscoId
  const amount = Math.round(Number(item.amount) || 0)
  const reference = String(item.reference ?? '').trim()
  if (!discoId || meterNumber.length < 8 || amount < 1 || !reference) return null
  return {
    id: String(item.id ?? reference),
    label: item.label ? String(item.label) : null,
    discoId,
    discoShort: String(item.discoShort ?? discoId),
    meterType: item.meterType === 'postpaid' ? 'postpaid' : 'prepaid',
    meterNumber,
    phone: item.phone ? String(item.phone) : undefined,
    amount,
    token: item.token ? String(item.token) : null,
    units: item.units ? String(item.units) : null,
    reference,
    createdAt: Number(item.createdAt) || Date.now(),
  }
}

export function readSavedMeters(userId: string | null | undefined): SavedMeter[] {
  if (!userId) return []
  return readJsonArray(`${SAVED_KEY}:${userId}`)
    .map(asSavedMeter)
    .filter((row): row is SavedMeter => Boolean(row))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 20)
}

export function upsertSavedMeter(
  userId: string,
  input: Omit<SavedMeter, 'id' | 'updatedAt'> & { id?: string },
): SavedMeter[] {
  const meterNumber = input.meterNumber.replace(/\D/g, '')
  const id = input.id || meterKey(input.discoId, meterNumber)
  const next: SavedMeter = {
    id,
    label: input.label.trim() || 'Meter',
    discoId: input.discoId,
    meterType: input.meterType,
    meterNumber,
    phone: input.phone,
    updatedAt: Date.now(),
  }
  const existing = readSavedMeters(userId).filter(
    (row) => row.id !== id && meterKey(row.discoId, row.meterNumber) !== meterKey(next.discoId, next.meterNumber),
  )
  const rows = [next, ...existing].slice(0, 20)
  writeJson(`${SAVED_KEY}:${userId}`, rows)
  return rows
}

export function removeSavedMeter(userId: string, id: string): SavedMeter[] {
  const rows = readSavedMeters(userId).filter((row) => row.id !== id)
  writeJson(`${SAVED_KEY}:${userId}`, rows)
  return rows
}

export function readPowerHistory(userId: string | null | undefined): PowerHistoryEntry[] {
  if (!userId) return []
  return readJsonArray(`${HISTORY_KEY}:${userId}`)
    .map(asHistoryEntry)
    .filter((row): row is PowerHistoryEntry => Boolean(row))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 40)
}

export function pushPowerHistory(
  userId: string,
  entry: Omit<PowerHistoryEntry, 'id' | 'createdAt'> & { id?: string; createdAt?: number },
): PowerHistoryEntry[] {
  const next: PowerHistoryEntry = {
    id: entry.id || entry.reference,
    label: entry.label,
    discoId: entry.discoId,
    discoShort: entry.discoShort,
    meterType: entry.meterType,
    meterNumber: entry.meterNumber.replace(/\D/g, ''),
    phone: entry.phone,
    amount: entry.amount,
    token: entry.token ?? null,
    units: entry.units ?? null,
    reference: entry.reference,
    createdAt: entry.createdAt || Date.now(),
  }
  const existing = readPowerHistory(userId).filter(
    (row) => row.reference !== next.reference && row.id !== next.id,
  )
  const rows = [next, ...existing].slice(0, 40)
  writeJson(`${HISTORY_KEY}:${userId}`, rows)
  return rows
}

/** Parse wallet history lines like "Electricity PHED · 1111111111111". */
export function parseElectricityHistoryDescription(description: string): {
  discoShort: string
  meterNumber: string
} | null {
  const match = String(description || '').match(/^Electricity\s+([A-Z0-9]+)\s*[·•]\s*(\d{8,20})/i)
  if (!match) return null
  return { discoShort: match[1].toUpperCase(), meterNumber: match[2] }
}
