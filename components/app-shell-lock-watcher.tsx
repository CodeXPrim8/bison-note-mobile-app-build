'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { lockWalletAfterLeavingApp } from '@/lib/auth/app-lock'

/**
 * Leaving /app for the website starts the soft-lock away timer.
 * Return within 1 minute → stay unlocked; after 1 minute → PIN on /app.
 */
export function AppShellLockWatcher() {
  const pathname = usePathname() || '/'

  useEffect(() => {
    lockWalletAfterLeavingApp(pathname)
  }, [pathname])

  return null
}
