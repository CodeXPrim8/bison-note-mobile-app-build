import { Resend } from 'resend'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ApiError } from '@/lib/api/errors'
import { contactEmail } from '@/lib/auth/pin'
import { getAppUrl, getResendConfig } from '@/lib/env'
import { BU_SITE_NAME, BU_SUPPORT_EMAIL, publicShareOrigin } from '@/lib/brand'
import { bucksLogoAttachment, bucksLogoHtml } from '@/lib/email/brand-logo'
import { getAdminUser, listAdminUsers, type AdminUserRow } from '@/lib/admin/users'
import { phoneLookupVariants } from '@/lib/phone'

export type MailAudience = 'all' | 'guest' | 'organizer' | 'affiliate' | 'user'

export type MailRecipient = {
  id: string
  name: string
  email: string
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_RECIPIENTS = 5000

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function personalize(template: string, name: string) {
  return template.replace(/\{\{\s*name\s*\}\}/gi, name)
}

function firstName(row: AdminUserRow) {
  return row.first_name?.trim() || row.name.split(/\s+/)[0] || row.name || 'there'
}

function maskEmail(email: string) {
  const [local, domain] = email.split('@')
  if (!domain) return '•••'
  return `${(local || '•').slice(0, 1)}•••@${domain}`
}

function matchesAudience(row: AdminUserRow, audience: MailAudience) {
  if (audience === 'all' || audience === 'user') return true
  if (audience === 'organizer') {
    return row.is_organizer || row.role === 'organizer' || row.role === 'celebrant'
  }
  if (audience === 'affiliate') return row.is_affiliate
  if (audience === 'guest') return !row.is_organizer && !row.is_affiliate
  return true
}

function chunk<T>(items: T[], size: number) {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

async function profileEmailsById(db: SupabaseClient, userIds: string[]) {
  const map = new Map<string, string>()
  for (const ids of chunk(userIds, 100)) {
    if (!ids.length) continue
    const { data, error } = await db.from('profiles').select('id, email').in('id', ids)
    if (error || !data) continue
    for (const row of data as Array<{ id?: string; email?: string | null }>) {
      const email = contactEmail(row.email ?? null)
      if (row.id && email) map.set(String(row.id), email)
    }
  }
  return map
}

async function profileEmailsByPhone(db: SupabaseClient, rows: AdminUserRow[]) {
  const map = new Map<string, string>()
  const variantToIds = new Map<string, string[]>()
  const variants: string[] = []
  for (const row of rows) {
    if (!row.phone) continue
    for (const variant of phoneLookupVariants(row.phone)) {
      variants.push(variant)
      const ids = variantToIds.get(variant) ?? []
      ids.push(row.id)
      variantToIds.set(variant, ids)
    }
  }
  const unique = [...new Set(variants)]
  for (const values of chunk(unique, 80)) {
    if (!values.length) continue
    for (const column of ['phone_e164', 'phone'] as const) {
      const { data, error } = await db.from('profiles').select(`email, ${column}`).in(column, values)
      if (error || !data) continue
      for (const row of data as Array<Record<string, unknown>>) {
        const email = contactEmail(typeof row.email === 'string' ? row.email : null)
        const phone = row[column] == null ? '' : String(row[column])
        if (!email || !phone) continue
        for (const id of variantToIds.get(phone) ?? []) {
          if (!map.has(id)) map.set(id, email)
        }
      }
    }
  }
  return map
}

async function listAudienceUsers(
  db: SupabaseClient,
  audience: MailAudience,
  userId?: string,
): Promise<AdminUserRow[]> {
  if (audience === 'user') {
    if (!userId) throw new ApiError(400, 'USER_REQUIRED', 'Pick a user to email.')
    const user = await getAdminUser(db, userId)
    if (!user) throw new ApiError(404, 'NOT_FOUND', 'User not found.')
    return [user]
  }

  const role = audience === 'all' ? '' : audience
  const collected: AdminUserRow[] = []
  let offset = 0
  const pageSize = 500
  for (let i = 0; i < 40; i += 1) {
    const listed = await listAdminUsers(db, { role, limit: pageSize, offset })
    collected.push(...listed.users)
    offset += listed.users.length
    if (!listed.users.length || listed.users.length < pageSize || offset >= listed.total) break
  }
  return collected.filter((row) => matchesAudience(row, audience))
}

export async function collectMailRecipients(
  db: SupabaseClient,
  audience: MailAudience,
  userId?: string,
): Promise<{
  audience: MailAudience
  scanned: number
  skipped_no_email: number
  skipped_deleted: number
  recipients: MailRecipient[]
}> {
  const users = await listAudienceUsers(db, audience, userId)
  const missing = users.filter((row) => !row.deleted && !contactEmail(row.email))
  const byId = await profileEmailsById(
    db,
    missing.map((row) => row.id),
  )
  const stillMissing = missing.filter((row) => !byId.has(row.id))
  const byPhone = await profileEmailsByPhone(db, stillMissing)
  const seen = new Set<string>()
  const recipients: MailRecipient[] = []
  let skippedNoEmail = 0
  let skippedDeleted = 0

  for (const row of users) {
    if (row.deleted) {
      skippedDeleted += 1
      continue
    }
    const email = contactEmail(row.email) || byId.get(row.id) || byPhone.get(row.id) || null
    if (!email || !EMAIL_RE.test(email)) {
      skippedNoEmail += 1
      continue
    }
    if (seen.has(email)) continue
    seen.add(email)
    recipients.push({ id: row.id, name: firstName(row), email })
    if (recipients.length >= MAX_RECIPIENTS) break
  }

  return {
    audience,
    scanned: users.length,
    skipped_no_email: skippedNoEmail,
    skipped_deleted: skippedDeleted,
    recipients,
  }
}

export async function previewMailAudience(
  db: SupabaseClient,
  audience: MailAudience,
  userId?: string,
) {
  const collected = await collectMailRecipients(db, audience, userId)
  return {
    audience: collected.audience,
    scanned: collected.scanned,
    skipped_no_email: collected.skipped_no_email,
    skipped_deleted: collected.skipped_deleted,
    recipient_count: collected.recipients.length,
    sample: collected.recipients.slice(0, 8).map((row) => ({
      name: row.name,
      email: maskEmail(row.email),
    })),
  }
}

function mailHtml(input: { name: string; subject: string; body: string; withLogo: boolean }) {
  const origin = getAppUrl()
  const site = publicShareOrigin()
  const siteLabel = site.replace(/^https?:\/\//, '')
  const body = escapeHtml(personalize(input.body, input.name)).replace(/\n/g, '<br />')
  const brand = input.withLogo
    ? bucksLogoHtml(56)
    : `<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:18px;font-weight:700;color:#0b1733">${escapeHtml(BU_SITE_NAME)}</p>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6fb;margin:0;padding:28px 12px">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #e4e9f2;border-radius:16px">
          <tr>
            <td style="padding:28px 32px 6px">${brand}</td>
          </tr>
          <tr>
            <td style="padding:10px 32px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#1c2433">
              <p style="margin:0 0 16px;font-size:16px;color:#0b1733">Hi ${escapeHtml(input.name)},</p>
              <div style="margin:0">${body}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 28px">
              <a href="${escapeHtml(origin)}/app" style="display:inline-block;background:#2f7bff;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:700;line-height:1;padding:12px 18px;border-radius:10px">Open Bucks</a>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px 20px;background:#0b1733;border-radius:0 0 16px 16px;font-family:Arial,Helvetica,sans-serif">
              <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:#ffffff">Bucks</p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#c5d0e6">A digital voucher, payments and event management platform.</p>
              <p style="margin:8px 0 0;font-size:12px;line-height:1.5">
                <a href="mailto:${escapeHtml(BU_SUPPORT_EMAIL)}" style="color:#9ec0ff;text-decoration:none">${escapeHtml(BU_SUPPORT_EMAIL)}</a>
                <span style="color:#8ea0c2"> · </span>
                <a href="${escapeHtml(site)}" style="color:#9ec0ff;text-decoration:none">${escapeHtml(siteLabel)}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`
}

function fromAddress(from: string | undefined) {
  const raw = (from || 'Bucks <onboarding@resend.dev>').trim()
  const match = raw.match(/<([^>]+)>/)
  const address = match?.[1] || (raw.includes('@') ? raw : 'onboarding@resend.dev')
  return `Bucks <${address}>`
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function sendAdminMail(input: {
  recipients: MailRecipient[]
  subject: string
  body: string
}) {
  const { apiKey, from } = getResendConfig()
  if (!apiKey?.trim()) {
    throw new ApiError(503, 'MAIL_NOT_CONFIGURED', 'Email sending is not configured. Set RESEND_API_KEY.')
  }
  if (!input.recipients.length) {
    throw new ApiError(400, 'NO_RECIPIENTS', 'No accounts in this audience have a real email address.')
  }

  const resend = new Resend(apiKey.trim())
  const sender = fromAddress(from)
  const logo = await bucksLogoAttachment()
  let sent = 0
  const failed: Array<{ email: string; reason: string }> = []

  const payloadFor = (recipient: MailRecipient) => ({
    from: sender,
    to: recipient.email,
    subject: personalize(input.subject, recipient.name),
    html: mailHtml({
      name: recipient.name,
      subject: input.subject,
      body: input.body,
      withLogo: Boolean(logo),
    }),
    text: `Hi ${recipient.name},\n\n${personalize(input.body, recipient.name)}\n`,
    attachments: logo ? [logo] : undefined,
  })

  async function sendOne(recipient: MailRecipient) {
    const result = await resend.emails.send(payloadFor(recipient))
    if (result.error) {
      failed.push({ email: recipient.email, reason: result.error.message || 'send failed' })
      return
    }
    sent += 1
  }

  // Send one message per person so the Bucks logo can travel inline.
  // Resend batch sending does not accept attachments.
  for (const pair of chunk(input.recipients, 2)) {
    await Promise.all(pair.map((recipient) => sendOne(recipient)))
    await sleep(550)
  }

  if (sent === 0) {
    const first = failed[0]?.reason || 'Could not send email.'
    const testingOnly = /only send testing emails to your own email/i.test(first)
    throw new ApiError(
      testingOnly ? 503 : 502,
      testingOnly ? 'MAIL_DOMAIN_REQUIRED' : 'MAIL_SEND_FAILED',
      testingOnly
        ? 'Resend is still on the test sender. Add a verified domain in RESEND_FROM before mailing all users.'
        : first,
    )
  }

  return {
    sent,
    failed: failed.length,
    failed_sample: failed.slice(0, 8).map((row) => ({
      email: maskEmail(row.email),
      reason: row.reason,
    })),
  }
}
