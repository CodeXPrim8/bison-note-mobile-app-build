import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'
import { upsertUserControl, writeAdminAudit } from '@/lib/admin/platform'
import { getAccountRoles, enableAccountRole, setAccountRoleFlag } from '@/lib/account/roles'
import { getAdminUserReferralSummary } from '@/lib/admin/referrals'
import { getAdminUser } from '@/lib/admin/users'
import { getBuNairaValue, roundMoney } from '@/lib/bu-rate'
import { normalizePhone } from '@/lib/phone'
import { moveLiveWallet } from '@/lib/wallet/move'
import { requireAdminPin } from '@/lib/admin/user-auth'
import { pinSchema } from '@/lib/auth/pin'

function mergeAdminHistory(
  transactions: Array<Record<string, unknown>>,
  ledger: Array<Record<string, unknown>>,
) {
  const rows = [
    ...ledger.map((row) => ({
      id: `ledger:${String(row.id ?? row.reference ?? '')}`,
      type: String(row.type ?? row.direction ?? 'wallet'),
      description: String(row.description ?? ''),
      amount: Math.abs(Number(row.naira ?? row.amount ?? 0)),
      direction: row.direction === 'debit' ? 'debit' : 'credit',
      created_at: String(row.created_at ?? ''),
      reference: typeof row.reference === 'string' ? row.reference : null,
    })),
    ...transactions.map((row) => {
      const meta =
        row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
          ? (row.metadata as Record<string, unknown>)
          : {}
      const direction = meta.direction === 'debit' || meta.direction === 'credit' ? meta.direction : null
      return {
        id: String(row.id ?? ''),
        type: String(row.type ?? 'wallet'),
        description: String(row.description ?? ''),
        amount: Math.abs(Number(row.amount ?? 0)),
        direction,
        created_at: String(row.created_at ?? ''),
        reference:
          typeof row.paystack_reference === 'string'
            ? row.paystack_reference
            : typeof meta.move_id === 'string'
              ? meta.move_id
              : null,
      }
    }),
  ]
  const seen = new Set<string>()
  return rows
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .filter((row) => {
      const key = row.reference
        ? `${row.reference}|${row.direction ?? ''}|${row.amount.toFixed(2)}`
        : `${row.id}|${row.created_at}`
      if (seen.has(key)) return false
      seen.add(key)
      const near = `${row.description}|${row.amount.toFixed(2)}|${row.created_at.slice(0, 16)}`
      if (seen.has(near)) return false
      seen.add(near)
      return true
    })
    .slice(0, 80)
}

const patchSchema = z.object({
  first_name: z.string().min(1).max(80).optional(),
  last_name: z.string().max(80).optional(),
  account_name: z.string().max(120).optional(),
  email: z.union([z.string().email(), z.literal(''), z.null()]).optional(),
  phone: z.string().min(7).optional(),
  role: z.enum(['guest', 'celebrant', 'vendor', 'merchant', 'organizer']).optional(),
  organizer: z.boolean().optional(),
  affiliate: z.boolean().optional(),
  vendor: z.boolean().optional(),
  suspended: z.boolean().optional(),
  organizer_suspended: z.boolean().optional(),
  note: z.string().max(500).optional(),
  credit_naira: z.number().optional(),
  admin_pin: z.string().optional(),
})

export async function GET(_request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const { db } = await requireAdmin()
    const { userId } = await context.params
    const listed = await getAdminUser(db, userId)
    if (!listed) throw new ApiError(404, 'NOT_FOUND', 'User not found')
    const [txRes, ledgerRes, roles, referrals] = await Promise.all([
      db.from('bu_transactions').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(80),
      db.from('bu_wallet_ledger').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(80),
      getAccountRoles(userId),
      getAdminUserReferralSummary(db, userId).catch(() => ({
        code: null,
        reward_bu: 1000,
        qualify_bu: 3000,
        earned_bu: 0,
        referred_count: 0,
        referrer: null,
      })),
    ])
    const naira = listed.naira
    const rate = getBuNairaValue()
    return successResponse({
      user: {
        id: listed.id,
        name: listed.name,
        first_name: listed.first_name,
        last_name: listed.last_name,
        account_name: listed.name,
        email: listed.email,
        phone_number: listed.phone,
        role: listed.role,
        roles: listed.roles,
      },
      wallet: {
        naira,
        bu: naira / (rate || 1),
      },
      roles: {
        ...roles,
        is_organizer: listed.is_organizer || roles.is_organizer,
        is_affiliate: listed.is_affiliate || roles.is_affiliate,
        is_super_admin: listed.is_super_admin || roles.is_super_admin,
        is_vendor: roles.is_vendor,
        affiliate_code: listed.affiliate_code || roles.affiliate_code,
      },
      control: {
        user_id: userId,
        suspended: listed.suspended,
        organizer_suspended: listed.organizer_suspended,
        deleted_at: listed.deleted_at,
        note: listed.note,
      },
      referrals,
      transactions: mergeAdminHistory(
        txRes.error ? [] : ((txRes.data ?? []) as Array<Record<string, unknown>>),
        ledgerRes.error ? [] : ((ledgerRes.data ?? []) as Array<Record<string, unknown>>),
      ),
    })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const { db, liveId, session } = await requireAdmin()
    const { userId } = await context.params
    const body = patchSchema.parse(await request.json())
    const updates: Record<string, unknown> = {}
    if (body.first_name) updates.first_name = body.first_name.trim()
    if (body.last_name !== undefined) updates.last_name = body.last_name.trim() || null
    if (body.account_name) updates.account_name = body.account_name.trim()
    if (body.email !== undefined) updates.email = body.email || null
    if (body.role) updates.role = body.role
    if (body.role === 'vendor' || body.role === 'merchant') {
      await enableAccountRole(userId, 'vendor').catch(() => undefined)
    }
    if (body.role === 'organizer' || body.role === 'celebrant') {
      await enableAccountRole(userId, 'organizer').catch(() => undefined)
    }
    if (body.phone) {
      const phone = normalizePhone(body.phone)
      if (!phone) throw new ApiError(400, 'INVALID_BU_ID', 'Enter a valid ɃU ID')
      updates.phone_number = phone
    }
    if (body.first_name || body.last_name !== undefined) {
      const current = await db.from('users').select('first_name, last_name').eq('id', userId).maybeSingle()
      const first = body.first_name ?? String((current.data as { first_name?: string } | null)?.first_name ?? '')
      const last = body.last_name ?? String((current.data as { last_name?: string } | null)?.last_name ?? '')
      updates.account_name = [first, last].filter(Boolean).join(' ')
    }
    if (Object.keys(updates).length) {
      const { error } = await db.from('users').update(updates).eq('id', userId)
      if (error) throw new ApiError(500, 'UPDATE_FAILED', error.message)
    }
    if (body.organizer) await enableAccountRole(userId, 'organizer')
    if (body.affiliate) await enableAccountRole(userId, 'affiliate')
    if (body.vendor !== undefined) await setAccountRoleFlag(userId, 'vendor', body.vendor)
    if (
      body.suspended !== undefined ||
      body.organizer_suspended !== undefined ||
      body.note !== undefined
    ) {
      await upsertUserControl(
        userId,
        {
          suspended: body.suspended,
          organizer_suspended: body.organizer_suspended,
          note: body.note,
        },
        db,
      )
    }
    if (typeof body.credit_naira === 'number' && body.credit_naira !== 0) {
      const pin = pinSchema.safeParse(body.admin_pin ?? '')
      if (!pin.success) {
        throw new ApiError(400, 'PIN_REQUIRED', 'Enter your Super Admin PIN before crediting or debiting this wallet.')
      }
      const adminPhone = session?.phone_e164 || session?.phone || null
      await requireAdminPin(adminPhone, pin.data)
      if (!Number.isFinite(body.credit_naira)) {
        throw new ApiError(400, 'INVALID_AMOUNT', 'Enter a valid naira amount')
      }
      const amount = roundMoney(Math.abs(body.credit_naira))
      if (!(amount > 0)) throw new ApiError(400, 'INVALID_AMOUNT', 'Enter an amount greater than zero')
      const credit = body.credit_naira > 0
      await moveLiveWallet(db, {
        userId,
        naira: amount,
        direction: credit ? 'credit' : 'debit',
        type: credit ? 'deposit' : 'withdrawal',
        description: credit ? 'Super Admin credit' : 'Super Admin debit',
        metadata: { admin: liveId, kind: credit ? 'admin_credit' : 'admin_debit' },
      })
    }
    const { admin_pin: _adminPin, ...auditBody } = body
    await writeAdminAudit(liveId, 'user.update', userId, auditBody as Record<string, unknown>)
    return successResponse({ ok: true }, 'Saved')
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ userId: string }> }) {
  try {
    const { db, liveId } = await requireAdmin()
    const { userId } = await context.params
    if (userId === liveId) throw new ApiError(400, 'CANNOT_DELETE_SELF', 'You cannot delete your own Super Admin account')
    await upsertUserControl(
      userId,
      {
        suspended: true,
        organizer_suspended: true,
        deleted_at: new Date().toISOString(),
        note: 'Removed from ɃU by Super Admin',
      },
      db,
    )
    await db.from('users').update({ role: 'guest' }).eq('id', userId)
    await writeAdminAudit(liveId, 'user.delete', userId)
    return successResponse({ ok: true }, 'User removed from ɃU')
  } catch (error) {
    return handleRouteError(error)
  }
}
