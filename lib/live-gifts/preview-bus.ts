import type { LiveGiftEvent } from '@/lib/live-gifts/catalog'

const STORAGE_KEY = 'bu_live_gift_preview_v1'
const CHANNEL = 'bu_live_gift_preview'

export type PreviewLiveState = {
  sessionTotal: number
  goalCurrent: number
  goalTarget: number
  recent: LiveGiftEvent[]
  lastEvent: LiveGiftEvent | null
}

const DEFAULT_STATE: PreviewLiveState = {
  sessionTotal: 41_100,
  goalCurrent: 384_000,
  goalTarget: 500_000,
  recent: [
    {
      id: 'seed-1',
      giftId: 'fire',
      tiktokUsername: '@chioma',
      amountNaira: 2_000,
      createdAt: Date.now() - 60_000,
      payMethod: 'test',
    },
    {
      id: 'seed-2',
      giftId: 'rose',
      tiktokUsername: '@jaycreates',
      amountNaira: 500,
      createdAt: Date.now() - 120_000,
      payMethod: 'test',
    },
    {
      id: 'seed-3',
      giftId: 'spark',
      tiktokUsername: '@theo_live',
      amountNaira: 200,
      createdAt: Date.now() - 180_000,
      payMethod: 'test',
    },
  ],
  lastEvent: null,
}

function readState(): PreviewLiveState {
  if (typeof window === 'undefined') return DEFAULT_STATE
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_STATE, recent: [...DEFAULT_STATE.recent] }
    const parsed = JSON.parse(raw) as PreviewLiveState
    return {
      ...DEFAULT_STATE,
      ...parsed,
      recent: Array.isArray(parsed.recent) ? parsed.recent.slice(0, 20) : DEFAULT_STATE.recent,
    }
  } catch {
    return { ...DEFAULT_STATE, recent: [...DEFAULT_STATE.recent] }
  }
}

function writeState(state: PreviewLiveState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  try {
    const bc = new BroadcastChannel(CHANNEL)
    bc.postMessage({ type: 'state', state })
    bc.close()
  } catch {
    /* older browsers */
  }
}

export function getPreviewLiveState() {
  return readState()
}

export function publishPreviewGift(event: LiveGiftEvent) {
  const prev = readState()
  const next: PreviewLiveState = {
    sessionTotal: prev.sessionTotal + event.amountNaira,
    goalCurrent: Math.min(prev.goalTarget, prev.goalCurrent + event.amountNaira),
    goalTarget: prev.goalTarget,
    recent: [event, ...prev.recent].slice(0, 20),
    lastEvent: event,
  }
  writeState(next)
  return next
}

export function clearPreviewLastEvent() {
  const prev = readState()
  const next = { ...prev, lastEvent: null }
  writeState(next)
  return next
}

export function resetPreviewLiveState() {
  const next = { ...DEFAULT_STATE, recent: [...DEFAULT_STATE.recent], lastEvent: null }
  writeState(next)
  return next
}

export function subscribePreviewLive(onChange: (state: PreviewLiveState) => void) {
  const emit = () => onChange(readState())
  emit()

  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) emit()
  }
  window.addEventListener('storage', onStorage)

  let bc: BroadcastChannel | null = null
  try {
    bc = new BroadcastChannel(CHANNEL)
    bc.onmessage = () => emit()
  } catch {
    bc = null
  }

  return () => {
    window.removeEventListener('storage', onStorage)
    bc?.close()
  }
}
