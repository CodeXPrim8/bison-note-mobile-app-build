'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

export function EventListingButton({
  eventId,
  listedPublicly,
  title,
  onChanged,
  size = 'default',
  className,
}: {
  eventId: string
  listedPublicly: boolean
  title: string
  onChanged?: (listedPublicly: boolean) => void
  size?: 'sm' | 'default'
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nextListed = !listedPublicly

  async function apply() {
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/events/${eventId}/listing`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listed_publicly: nextListed }),
    })
    const json = await res.json().catch(() => null)
    setBusy(false)
    if (res.status === 401) {
      window.location.assign(`/login?next=${encodeURIComponent(`/organizer/events/${eventId}`)}`)
      return
    }
    if (!json?.status) {
      setError(json?.message ?? 'Could not update listing')
      return
    }
    setOpen(false)
    onChanged?.(Boolean(json.data?.listed_publicly))
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return
        setOpen(next)
        if (!next) setError(null)
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          size={size}
          variant={listedPublicly ? 'outline' : 'secondary'}
          className={className}
          onClick={(event) => event.stopPropagation()}
        >
          {listedPublicly ? 'Remove from public' : 'List publicly'}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {listedPublicly ? `Remove ${title} from public?` : `List ${title} publicly?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {listedPublicly
              ? 'It will leave the public events calendar. Invite links and ticket holders still work — guests just won’t find it by browsing.'
              : 'It will show on the public events calendar and can be discovered by anyone.'}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <Button
            type="button"
            variant={listedPublicly ? 'destructive' : 'default'}
            disabled={busy}
            onClick={() => {
              void apply()
            }}
          >
            {busy ? 'Saving…' : listedPublicly ? 'Remove from public' : 'List publicly'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
