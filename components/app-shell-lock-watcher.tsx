'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { lockWalletAfterLeavingApp } from '@/lib/auth/app-lock'

/**
 * Website (and any non-wallet route) while logged in must not keep the
 * wallet unlocked. Returning to /app always asks for PIN.
 */
export function AppShellLockWatcher() {
  const pathname = usePathname() || '/'

  useEffect(() => {
    lockWalletAfterLeavingApp(pathname)
  }, [pathname])

  return null
}
