'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MobileNavDrawer } from '@/components/web/mobile-nav-drawer'
import { cn } from '@/lib/utils'
import { ADMIN_APP_PATH, adminAppPath } from '@/lib/admin/path'

const AFFILIATE_LINKS = [
  { href: '/affiliate', label: 'Desk' },
  { href: '/app', label: 'Ƀucks wallet' },
  { href: '/organizer', label: 'Organiser' },
  { href: '/events', label: 'Events' },
]

const ADMIN_LINKS = [
  { href: adminAppPath(), label: 'Overview' },
  { href: adminAppPath('vtu'), label: 'Bills & VTU' },
  { href: adminAppPath('threats'), label: 'Threat Intel' },
  { href: adminAppPath('users'), label: 'Users' },
  { href: adminAppPath('mail'), label: 'Mail' },
  { href: adminAppPath('activity'), label: 'Activity' },
  { href: adminAppPath('events'), label: 'Events' },
  { href: adminAppPath('money'), label: 'Money' },
  { href: adminAppPath('withdrawals'), label: 'Withdrawals' },
  { href: adminAppPath('support'), label: 'Support' },
  { href: adminAppPath('ads'), label: 'Adverts' },
  { href: adminAppPath('rates'), label: 'ɃU rate' },
]

function ShellNav({
  id,
  title,
  links,
}: {
  id: string
  title: string
  links: Array<{ href: string; label: string }>
}) {
  const pathname = usePathname()
  const current = links.find(
    (item) =>
      pathname === item.href ||
      (item.href !== ADMIN_APP_PATH && item.href !== '/affiliate' && pathname.startsWith(item.href)),
  )

  function Links({ onNavigate }: { onNavigate?: () => void }) {
    return (
      <nav className="space-y-1 text-sm">
        {links.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              'block rounded-lg px-3 py-2.5 transition',
              pathname === item.href || (item.href !== ADMIN_APP_PATH && pathname.startsWith(`${item.href}/`))
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    )
  }

  return (
    <>
      <aside className="hidden w-60 shrink-0 border-r border-border bg-card p-4 md:block">
        <Link href="/" className="mb-6 block text-lg font-bold text-primary">
          {title}
        </Link>
        <Links />
      </aside>
      <header className="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 md:hidden">
        <Link href={links[0]?.href ?? '/'} className="font-bold text-primary">
          {title}
        </Link>
        <p className="truncate text-sm text-muted-foreground">{current?.label}</p>
        <MobileNavDrawer id={id} title={title}>
          {(close) => <Links onNavigate={close} />}
        </MobileNavDrawer>
      </header>
    </>
  )
}

export function AffiliateNav() {
  return <ShellNav id="affiliate-mobile-nav" title="Ƀucks Affiliate" links={AFFILIATE_LINKS} />
}

export function AdminNav() {
  return <ShellNav id="admin-mobile-nav" title="Ƀucks Super Admin" links={ADMIN_LINKS} />
}
