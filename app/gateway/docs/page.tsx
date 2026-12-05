import Link from 'next/link'
import { SiteFooter, SiteHeader } from '@/components/web/site-chrome'

export default function GatewayDocs() {
  return (
    <div className="bu-site min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 py-16">
        <p className="bu-site-kicker">Ƀucks Gateway</p>
        <div className="mt-3 inline-flex items-center rounded-full border border-[color:var(--bu-cyan)]/35 bg-[color:var(--bu-cyan)]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--bu-cyan)]">
          Coming soon
        </div>
        <h1 className="bu-site-h2 mt-4">API reference</h1>
        <p className="bu-site-copy mt-4">
          Gateway docs are not public yet. When we launch, you&apos;ll get initialize, verify, widget, and webhook guides
          here.
        </p>
        <div className="bu-site-cta-row mt-8">
          <Link href="/gateway" className="bu-site-btn bu-site-btn-primary">
            Back to Gateway
          </Link>
          <Link href="/organizer/events/create" className="bu-site-btn bu-site-btn-ghost">
            Create an event
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
