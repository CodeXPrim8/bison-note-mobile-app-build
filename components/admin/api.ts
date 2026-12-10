import { ADMIN_APP_PATH, toPublicAdminApiPath } from '@/lib/admin/path'

export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(toPublicAdminApiPath(path), {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  const json = await res.json()
  if (res.status === 401 && json.code !== 'WRONG_PIN' && json.code !== 'ADMIN_NOT_FOUND') {
    window.location.assign(`/login?next=${encodeURIComponent(ADMIN_APP_PATH)}`)
    throw new Error('Sign in required')
  }
  if (!json.status) throw new Error(json.message ?? 'Request failed')
  return json.data as T
}
