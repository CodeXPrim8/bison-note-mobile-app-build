'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { adminFetch } from '@/components/admin/api'
import { adminAppPath } from '@/lib/admin/path'

type Audience = 'all' | 'guest' | 'organizer' | 'affiliate' | 'user'

type Preview = {
  audience: Audience
  scanned: number
  skipped_no_email: number
  skipped_deleted: number
  recipient_count: number
  sample: Array<{ name: string; email: string }>
}

type SendResult = {
  sent: number
  failed: number
  recipient_count: number
  skipped_no_email: number
}

const AUDIENCES: Array<{ id: Audience; label: string }> = [
  { id: 'all', label: 'All users' },
  { id: 'guest', label: 'Guests' },
  { id: 'organizer', label: 'Organisers' },
  { id: 'affiliate', label: 'Affiliates' },
]

function AdminMailForm() {
  const params = useSearchParams()
  const presetUserId = params.get('user')?.trim() || ''
  const presetName = params.get('name')?.trim() || ''
  const [audience, setAudience] = useState<Audience>(presetUserId ? 'user' : 'all')
  const [userId] = useState(presetUserId)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [adminPin, setAdminPin] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [loadingPreview, setLoadingPreview] = useState(true)

  const query = useMemo(() => {
    const next = new URLSearchParams({ audience })
    if (audience === 'user' && userId) next.set('user_id', userId)
    return next.toString()
  }, [audience, userId])

  useEffect(() => {
    setLoadingPreview(true)
    setError(null)
    setConfirming(false)
    adminFetch<Preview>(`/api/admin/mail?${query}`)
      .then(setPreview)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoadingPreview(false))
  }, [query])

  useEffect(() => {
    setConfirming(false)
  }, [subject, body, audience])

  async function send() {
    if (busy) return
    setBusy(true)
    setError(null)
    setNote(null)
    try {
      const result = await adminFetch<SendResult>('/api/admin/mail', {
        method: 'POST',
        body: JSON.stringify({
          audience,
          user_id: audience === 'user' ? userId : undefined,
          subject: subject.trim(),
          body: body.trim(),
          admin_pin: adminPin,
        }),
      })
      setNote(
        result.failed
          ? `Sent ${result.sent} of ${result.recipient_count}. ${result.failed} failed. ${result.skipped_no_email} had no real email.`
          : `Sent ${result.sent} email${result.sent === 1 ? '' : 's'}. ${result.skipped_no_email} account${result.skipped_no_email === 1 ? '' : 's'} had no real email.`,
      )
      setAdminPin('')
      setConfirming(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send email')
    } finally {
      setBusy(false)
    }
  }

  const canSend = subject.trim().length >= 2 && body.trim().length >= 2 && adminPin.replace(/\D/g, '').length >= 4

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-300">Broadcast</p>
        <h1 className="mt-1 text-3xl font-bold">Mail</h1>
        <p className="text-sm text-muted-foreground">
          Send one message to every user with a real email, or narrow it to guests, organisers, or affiliates.
          Each person gets a private copy. Use {'{{name}}'} in the subject or body to insert their first name.
        </p>
        <p className="mt-2 text-sm">
          <Link href={adminAppPath('users')} className="text-sky-300 underline">
            Back to users
          </Link>
        </p>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex items-center gap-2 text-amber-300">
          <Mail className="h-4 w-4" />
          <p className="text-xs uppercase tracking-wider">Audience</p>
        </div>
        {audience === 'user' ? (
          <p className="text-sm">
            Sending to one account{presetName ? `: ${presetName}` : ''}.{' '}
            <button type="button" className="text-sky-300 underline" onClick={() => setAudience('all')}>
              Switch to all users
            </button>
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {AUDIENCES.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant={audience === item.id ? 'default' : 'outline'}
                onClick={() => setAudience(item.id)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          {loadingPreview
            ? 'Counting recipients…'
            : preview
              ? `${preview.recipient_count} recipient${preview.recipient_count === 1 ? '' : 's'} · ${preview.skipped_no_email} skipped (no real email) · ${preview.skipped_deleted} removed`
              : 'No preview yet'}
        </p>
        {preview?.sample.length ? (
          <p className="text-xs text-muted-foreground">
            Sample: {preview.sample.map((row) => `${row.name} (${row.email})`).join(' · ')}
          </p>
        ) : null}
      </Card>

      <Card className="space-y-3 p-5">
        <Input
          placeholder="Subject"
          value={subject}
          maxLength={140}
          onChange={(e) => setSubject(e.target.value)}
        />
        <Textarea
          placeholder="Write the message. New lines are kept."
          value={body}
          maxLength={8000}
          className="min-h-40"
          onChange={(e) => setBody(e.target.value)}
        />
        <Input
          placeholder="Your Super Admin PIN"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={adminPin}
          onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {note ? <p className="text-sm text-emerald-300">{note}</p> : null}
        {confirming ? (
          <div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
            <p className="text-sm">
              Send “{subject.trim()}” to {preview?.recipient_count ?? 0}{' '}
              {(preview?.recipient_count ?? 0) === 1 ? 'user' : 'users'}? Each address stays private.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || !canSend || !preview?.recipient_count} onClick={() => void send()}>
                {busy ? 'Sending…' : 'Confirm send'}
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            disabled={busy || !canSend || !preview?.recipient_count}
            onClick={() => setConfirming(true)}
          >
            {audience === 'user'
              ? 'Review email'
              : `Review send to ${preview?.recipient_count ?? 0} user${preview?.recipient_count === 1 ? '' : 's'}`}
          </Button>
        )}
      </Card>
    </div>
  )
}

export default function AdminMailPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading mail…</p>}>
      <AdminMailForm />
    </Suspense>
  )
}
