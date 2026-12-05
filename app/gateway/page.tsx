import Link from 'next/link'
import { SiteFooter, SiteHeader } from '@/components/web/site-chrome'
import { Card } from '@/components/ui/card'

export default function GatewayPage() {
  return (
    <div className="bu-site min-h-screen">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-16">
        <p className="bu-site-kicker">Ƀucks Gateway</p>
        <div className="mt-3 inline-flex items-center rounded-full border border-[color:var(--bu-cyan)]/35 bg-[color:var(--bu-cyan)]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--bu-cyan)]">
          Coming soon
        </div>
        <h1 className="bu-site-h2 mt-4">Keep your website. Take ticket money through Ƀucks.</h1>
        <p className="bu-site-copy mt-4 max-w-2xl">
          Gateway lets developers plug Ƀucks into their own checkout — guests pay through Ƀucks, tickets stay in Ƀucks
          Access. We&apos;re finishing the public rollout.
        </p>
        <div className="bu-site-cta-row mt-8">
          <Link href="/organizer/events/create" className="bu-site-btn bu-site-btn-primary">
            Create an event on Ƀucks
          </Link>
          <Link href="/app" className="bu-site-btn bu-site-btn-ghost">
            Open Ƀucks
          </Link>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {[
            ['Your brand', 'Sell on your own site — Ƀucks handles payment and tickets.'],
            ['Keys & verify', 'Secret key, public key, initialize, redirect, verify.'],
            ['Webhooks', 'ticket.purchased and sold-out alerts signed for your server.'],
          ].map(([title, body]) => (
            <Card key={title} className="p-6 opacity-90">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{body}</p>
            </Card>
          ))}
        </div>
        <p className="mt-10 text-sm text-muted-foreground">
          API docs and merchant keys will unlock when Gateway launches.
        </p>
      </main>
      <SiteFooter />
    </div>
  )
}
