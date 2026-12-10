import { z } from 'zod'
import { handleRouteError, successResponse, ApiError } from '@/lib/api/errors'
import { requireAdmin } from '@/lib/admin/session'
import { writeAdminAudit } from '@/lib/admin/platform'
import { requireAdminPin } from '@/lib/admin/user-auth'
import { pinSchema } from '@/lib/auth/pin'
import { collectMailRecipients, previewMailAudience, sendAdminMail, type MailAudience } from '@/lib/email/admin-mail'

export const maxDuration = 60

const audienceSchema = z.enum(['all', 'guest', 'organizer', 'affiliate', 'user'])

const sendSchema = z.object({
  audience: audienceSchema.default('all'),
  user_id: z.string().min(1).optional(),
  subject: z.string().trim().min(2).max(140),
  body: z.string().trim().min(2).max(8000),
  admin_pin: pinSchema,
})

function parseAudience(raw: string | null): MailAudience {
  const value = (raw ?? 'all').trim().toLowerCase()
  const parsed = audienceSchema.safeParse(value)
  return parsed.success ? parsed.data : 'all'
}

export async function GET(request: Request) {
  try {
    const { db } = await requireAdmin()
    const url = new URL(request.url)
    const audience = parseAudience(url.searchParams.get('audience'))
    const userId = url.searchParams.get('user_id')?.trim() || undefined
    if (audience === 'user' && !userId) {
      throw new ApiError(400, 'USER_REQUIRED', 'Pick a user to preview this email.')
    }
    const preview = await previewMailAudience(db, audience, userId)
    return successResponse(preview)
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const { db, liveId, session } = await requireAdmin()
    const body = sendSchema.parse(await request.json())
    if (body.audience === 'user' && !body.user_id) {
      throw new ApiError(400, 'USER_REQUIRED', 'Pick a user to email.')
    }
    const adminPhone = session?.phone_e164 || session?.phone || null
    await requireAdminPin(adminPhone, body.admin_pin)

    const collected = await collectMailRecipients(db, body.audience, body.user_id)
    const result = await sendAdminMail({
      recipients: collected.recipients,
      subject: body.subject,
      body: body.body,
    })

    await writeAdminAudit(liveId, 'mail.bulk.send', body.user_id ?? body.audience, {
      audience: body.audience,
      subject: body.subject,
      scanned: collected.scanned,
      recipient_count: collected.recipients.length,
      skipped_no_email: collected.skipped_no_email,
      sent: result.sent,
      failed: result.failed,
    })

    return successResponse(
      {
        ...result,
        audience: body.audience,
        scanned: collected.scanned,
        skipped_no_email: collected.skipped_no_email,
        skipped_deleted: collected.skipped_deleted,
        recipient_count: collected.recipients.length,
      },
      result.failed
        ? `Sent ${result.sent} email${result.sent === 1 ? '' : 's'}; ${result.failed} failed.`
        : `Sent ${result.sent} email${result.sent === 1 ? '' : 's'}.`,
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
