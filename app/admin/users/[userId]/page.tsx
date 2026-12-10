'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatNaira } from '@/lib/money'
import { adminFetch } from '@/components/admin/api'
import { adminAppPath } from '@/lib/admin/path'

type ReferralSummary = {
  code: string | null
  reward_bu: number
  qualify_bu: number
  earned_bu: number
  referred_count: number
  referrer: {
    id: string
    name: string
    phone: string | null
    email: string | null
    code: string | null
    naira: number
    bu: number
  } | null
}

type Detail = {
  user: Record<string, unknown> & {
    name?: string
    id: string
    role?: string
    roles?: string[]
    phone_number?: string
    email?: string
  }
  wallet: { naira: number; bu: number }
  roles: {
    is_organizer: boolean
    is_affiliate: boolean
    is_vendor?: boolean
    is_super_admin?: boolean
    affiliate_code: string | null
  }
  control: { suspended: boolean; organizer_suspended: boolean; deleted_at: string | null; note: string | null }
  referrals?: ReferralSummary
  transactions: Array<Record<string, unknown>>
}

type AuthVault = {
  unlocked: boolean
  pin_set: boolean
  pin_hash_kind: 'bcrypt' | 'legacy' | 'none'
  login_method: string
  phone: string | null
  pin_updated?: boolean
}

export default function AdminUserDetailPage() {
  const params = useParams<{ userId: string }>()
  const router = useRouter()
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [role, setRole] = useState('guest')
  const [note, setNote] = useState('')
  const [credit, setCredit] = useState('')
  const [walletBusy, setWalletBusy] = useState(false)
  const [walletAction, setWalletAction] = useState<'credit' | 'debit' | null>(null)
  const [walletPin, setWalletPin] = useState('')
  const [walletError, setWalletError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [adminPin, setAdminPin] = useState('')
  const [newUserPin, setNewUserPin] = useState('')
  const [confirmUserPin, setConfirmUserPin] = useState('')
  const [authVault, setAuthVault] = useState<AuthVault | null>(null)
  const [authBusy, setAuthBusy] = useState(false)

  async function load() {
    const next = await adminFetch<Detail>(`/api/admin/users/${params.userId}`)
    setData(next)
    setRole(String(next.user.role ?? 'guest'))
    setNote(next.control.note ?? '')
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.userId])

  async function patch(body: Record<string, unknown>, ok = 'Saved') {
    setError(null)
    setWalletError(null)
    try {
      await adminFetch(`/api/admin/users/${params.userId}`, { method: 'PATCH', body: JSON.stringify(body) })
      setMessage(ok)
      await load()
      return true
    } catch (err) {
      const message = (err as Error).message
      setError(message)
      if (typeof body.credit_naira === 'number') setWalletError(message)
      return false
    }
  }

  async function removeUser() {
    if (!window.confirm('Remove this user from ɃU? They will not be able to sign in.')) return
    try {
      await adminFetch(`/api/admin/users/${params.userId}`, { method: 'DELETE' })
      router.push(adminAppPath('users'))
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function unlockAuth() {
    setAuthBusy(true)
    setError(null)
    try {
      const next = await adminFetch<AuthVault>(`/api/admin/users/${params.userId}/auth`, {
        method: 'POST',
        body: JSON.stringify({ action: 'unlock', admin_pin: adminPin }),
      })
      setAuthVault(next)
      setMessage('Auth vault unlocked')
    } catch (err) {
      setError((err as Error).message)
      setAuthVault(null)
    } finally {
      setAuthBusy(false)
    }
  }

  async function changeUserPassword() {
    if (newUserPin.length < 4) {
      setError('New password must be 4–6 digits.')
      return
    }
    if (newUserPin !== confirmUserPin) {
      setError('New password and confirmation do not match.')
      return
    }
    setAuthBusy(true)
    setError(null)
    try {
      const next = await adminFetch<AuthVault>(`/api/admin/users/${params.userId}/auth`, {
        method: 'POST',
        body: JSON.stringify({
          action: 'change_password',
          admin_pin: adminPin,
          new_pin: newUserPin,
          confirm_pin: confirmUserPin,
        }),
      })
      setAuthVault(next)
      setNewUserPin('')
      setConfirmUserPin('')
      setMessage('User password updated')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setAuthBusy(false)
    }
  }

  if (error && !data) return <p className="text-destructive">{error}</p>
  if (!data) return <p className="text-muted-foreground">Loading user…</p>

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-300">Customer lookup</p>
        <h1 className="mt-1 text-3xl font-bold">{data.user.name}</h1>
        <p className="text-sm text-muted-foreground">
          {data.user.phone_number} · {data.user.email || 'no email'}
        </p>
        <div className="mt-3 flex flex-wrap gap-1">
          {(Array.isArray(data.user.roles) && data.user.roles.length
            ? data.user.roles
            : [
                data.roles.is_super_admin ? 'Super Admin' : null,
                data.roles.is_organizer ? 'Organiser' : null,
                data.roles.is_vendor ? 'Vendor' : null,
                data.roles.is_affiliate ? 'Affiliate' : null,
                !data.roles.is_organizer &&
                !data.roles.is_vendor &&
                !data.roles.is_affiliate &&
                !data.roles.is_super_admin
                  ? 'Guest'
                  : null,
              ].filter(Boolean)
          ).map((label) => (
            <span
              key={String(label)}
              className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200"
            >
              {String(label)}
            </span>
          ))}
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {message && <p className="text-sm text-emerald-300">{message}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Balance</p>
          <p className="mt-2 text-3xl font-bold">{formatNaira(data.wallet.naira)}</p>
          <p className="text-sm text-muted-foreground">{data.wallet.bu.toLocaleString()} ɃU</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Account roles</p>
          <p className="mt-2 text-sm">
            {data.roles.is_organizer ? 'Organiser' : 'Not organiser'} ·{' '}
            {data.roles.is_vendor ? 'Vendor' : 'Not vendor'} ·{' '}
            {data.roles.is_affiliate ? `Affiliate ${data.roles.affiliate_code}` : 'Not affiliate'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Status</p>
          <p className="mt-2 text-sm">
            {data.control.deleted_at ? 'Removed' : data.control.suspended ? 'Suspended' : 'Active'}
            {data.control.organizer_suspended ? ' · organiser frozen' : ''}
          </p>
        </Card>
      </div>
      <Card className="space-y-4 p-6">
        <div>
          <h2 className="font-semibold">Referrals</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Who invited this account, and how many friends they brought in.
            {data.referrals?.code ? ` Their code: ${data.referrals.code}.` : ''}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Referred by</p>
            {data.referrals?.referrer ? (
              <>
                <Link
                  href={adminAppPath(`users/${data.referrals.referrer.id}`)}
                  className="mt-1 block text-lg font-semibold text-amber-100 hover:underline"
                >
                  {data.referrals.referrer.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {data.referrals.referrer.phone || 'no phone'}
                  {data.referrals.referrer.code ? ` · ${data.referrals.referrer.code}` : ''}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">No referrer on this account</p>
            )}
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Friends referred</p>
            {(data.referrals?.referred_count ?? 0) > 0 ? (
              <Link
                href={adminAppPath(`users/${params.userId}/referrals`)}
                className="mt-1 block text-3xl font-bold text-amber-100 hover:underline"
              >
                {data.referrals?.referred_count ?? 0}
              </Link>
            ) : (
              <p className="mt-1 text-3xl font-bold tabular-nums">0</p>
            )}
            <p className="text-xs text-muted-foreground">
              {(data.referrals?.referred_count ?? 0) > 0
                ? 'Click to open their referrals'
                : 'No friends joined with their code yet'}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Referral earnings</p>
            <p className="mt-1 text-3xl font-bold tabular-nums">
              {(data.referrals?.earned_bu ?? 0).toLocaleString()} ɃU
            </p>
            <p className="text-xs text-muted-foreground">
              Paid after friends fund/spend {(data.referrals?.qualify_bu ?? 3000).toLocaleString()} ɃU
            </p>
          </div>
        </div>
        {(data.referrals?.referred_count ?? 0) > 0 ? (
          <Link
            href={adminAppPath(`users/${params.userId}/referrals`)}
            className="inline-flex text-sm font-medium text-amber-200 hover:underline"
          >
            View referred people →
          </Link>
        ) : null}
      </Card>
      <Card className="space-y-4 p-6">
        <div>
          <h2 className="font-semibold">Change user password</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Enter your Super Admin PIN, then the user’s new login password (4–6 digits). Old passwords cannot be shown.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Your Super Admin PIN"
            value={adminPin}
            onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="max-w-[200px]"
          />
          <Button variant="outline" disabled={authBusy || adminPin.length < 4} onClick={() => void unlockAuth()}>
            Check status
          </Button>
        </div>
        {authVault?.unlocked ? (
          <div className="rounded-xl border border-amber-400/20 bg-amber-500/5 p-3 text-sm">
            <p>
              Login method: <span className="font-semibold">{authVault.login_method}</span>
              {' · '}
              Password set:{' '}
              <span className="font-semibold">{authVault.pin_set ? 'Yes' : 'No'}</span>
              {authVault.pin_hash_kind !== 'none' ? ` · ${authVault.pin_hash_kind}` : ''}
            </p>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="New password (4–6 digits)"
            value={newUserPin}
            onChange={(e) => setNewUserPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="max-w-[220px]"
          />
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Confirm password"
            value={confirmUserPin}
            onChange={(e) => setConfirmUserPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="max-w-[220px]"
          />
          <Button
            disabled={
              authBusy ||
              adminPin.length < 4 ||
              newUserPin.length < 4 ||
              confirmUserPin.length < 4 ||
              newUserPin !== confirmUserPin
            }
            onClick={() => void changeUserPassword()}
          >
            {authBusy ? 'Saving…' : 'Change password'}
          </Button>
        </div>
      </Card>
      <Card className="space-y-3 p-6">
        <h2 className="font-semibold">Controls</h2>
        <div className="flex flex-wrap gap-2">
          <select className="rounded-md border bg-background px-3 py-2 text-sm" value={role} onChange={(e) => setRole(e.target.value)}>
            {['guest', 'celebrant', 'vendor', 'merchant', 'organizer'].map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={() => void patch({ role }, 'Role updated')}>
            Change role
          </Button>
          <Button variant="outline" onClick={() => void patch({ organizer: true }, 'Organiser enabled')}>
            Make organiser
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              void patch(
                { vendor: !data.roles.is_vendor },
                data.roles.is_vendor ? 'Vendor revoked' : 'Vendor enabled',
              )
            }
          >
            {data.roles.is_vendor ? 'Revoke vendor' : 'Make vendor'}
          </Button>
          <Button variant="outline" onClick={() => void patch({ affiliate: true }, 'Affiliate enabled')}>
            Make affiliate
          </Button>
          <Button variant="outline" onClick={() => void patch({ suspended: !data.control.suspended }, data.control.suspended ? 'Unsuspended' : 'Suspended')}>
            {data.control.suspended ? 'Unsuspend' : 'Suspend account'}
          </Button>
          <Button
            variant="outline"
            onClick={() => void patch({ organizer_suspended: !data.control.organizer_suspended }, 'Organiser updated')}
          >
            {data.control.organizer_suspended ? 'Unfreeze organiser' : 'Suspend organiser'}
          </Button>
          <Button variant="destructive" onClick={() => void removeUser()}>
            Delete from ɃU
          </Button>
        </div>
        <div className="flex gap-2">
          <Input placeholder="Internal note" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button variant="outline" onClick={() => void patch({ note }, 'Note saved')}>
            Save note
          </Button>
        </div>
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Credit adds naira to this wallet. Debit removes naira. Your Super Admin PIN is required before either one.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input
              inputMode="decimal"
              placeholder="Amount in naira"
              value={credit}
              onChange={(e) => {
                setCredit(e.target.value.replace(/[^\d.]/g, ''))
                setWalletAction(null)
                setWalletPin('')
              }}
              className="max-w-[220px]"
            />
            <Button
              disabled={walletBusy}
              onClick={() => {
                const naira = Number(credit)
                if (!Number.isFinite(naira) || naira <= 0) {
                  setError('Enter an amount greater than zero to credit.')
                  return
                }
                setError(null)
                setWalletError(null)
                setWalletPin('')
                setWalletAction('credit')
              }}
            >
              Credit wallet
            </Button>
            <Button
              variant="outline"
              disabled={walletBusy}
              onClick={() => {
                const naira = Number(credit)
                if (!Number.isFinite(naira) || naira <= 0) {
                  setError('Enter an amount greater than zero to debit.')
                  return
                }
                setError(null)
                setWalletError(null)
                setWalletPin('')
                setWalletAction('debit')
              }}
            >
              Debit wallet
            </Button>
          </div>
          {walletAction ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/5 p-3">
              <p className="w-full text-sm">
                Enter your Super Admin PIN to {walletAction} {formatNaira(Number(credit) || 0)}.
              </p>
              {walletError ? <p className="w-full text-sm text-destructive">{walletError}</p> : null}
              <Input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Super Admin PIN"
                value={walletPin}
                onChange={(e) => setWalletPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="max-w-[200px]"
              />
              <Button
                disabled={walletBusy || walletPin.length < 4}
                onClick={() => {
                  const naira = Number(credit)
                  if (!Number.isFinite(naira) || naira <= 0 || walletPin.length < 4) {
                    setError('Enter your Super Admin PIN to continue.')
                    return
                  }
                  const action = walletAction
                  setWalletBusy(true)
                  void patch(
                    { credit_naira: action === 'credit' ? naira : -naira, admin_pin: walletPin },
                    action === 'credit' ? 'Wallet credited' : 'Wallet debited',
                  )
                    .then((ok) => {
                      if (ok) {
                        setCredit('')
                        setWalletAction(null)
                        setWalletPin('')
                      }
                    })
                    .finally(() => {
                      setWalletBusy(false)
                      setWalletPin('')
                    })
                }}
              >
                {walletBusy ? 'Checking PIN…' : walletAction === 'credit' ? 'Confirm credit' : 'Confirm debit'}
              </Button>
              <Button
                variant="outline"
                disabled={walletBusy}
                onClick={() => {
                  setWalletAction(null)
                  setWalletPin('')
                  setWalletError(null)
                }}
              >
                Cancel
              </Button>
            </div>
          ) : null}
        </div>
      </Card>
      <Card className="p-6">
        <h2 className="font-semibold">History</h2>
        <div className="mt-3 space-y-2 text-sm">
          {data.transactions.length === 0 && <p className="text-muted-foreground">No wallet history.</p>}
          {data.transactions.map((row) => {
            const debit = row.direction === 'debit'
            const creditRow = row.direction === 'credit'
            return (
              <div key={String(row.id)} className="flex justify-between border-b border-white/5 py-2">
                <span>
                  {String(row.type)} · {String(row.description ?? '')}
                </span>
                <span className={debit ? 'text-rose-300' : creditRow ? 'text-emerald-300' : undefined}>
                  {debit ? '−' : creditRow ? '+' : ''}
                  {formatNaira(Number(row.amount || 0))}
                </span>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
