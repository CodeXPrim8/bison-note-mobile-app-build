import { optionalEnv } from '@/lib/env'
import type { SupportMessage } from '@/lib/support-chat'

const HAND_OFF =
  'Customer care can still reply here if you need a person. Leave this chat open.'

function faqReply(text: string): string | null {
  const q = text.toLowerCase()

  if (/^(hi|hello|hey|good\s*(morning|afternoon|evening)|howdy)\b/.test(q.trim())) {
    return `Hello — I’m Ƀucks Assist. Ask about wallet, bank send, fees, tickets, or PIN. ${HAND_OFF}`
  }

  if (/bank send|send to bank|withdraw|payout|paystack|squad|paused transfer|automatic bank|third party/.test(q)) {
    return [
      'If bank send is unavailable, Ƀucks apologises and keeps your ɃU safe. You can send ɃU directly to the person instead while bank sends are under maintenance.',
      'When bank sends work again after a successful payout, the maintenance notice clears for everyone.',
      HAND_OFF,
    ].join(' ')
  }

  if (/pay.?in|fund|top.?up|virtual account|dva|credit.*wallet|how.*(add|put).*money/.test(q)) {
    return [
      'To add ɃU, open Buy / Fund and transfer into your funding account.',
      'Money received from another bank is credited in full — no receive fee.',
      HAND_OFF,
    ].join(' ')
  }

  if (/fee|charge|stamp|how much.*(cost|fee)|pricing/.test(q)) {
    return [
      'Receiving from another bank is free. Fees only apply when you send to another bank.',
      'You get ₦20,000 free send volume per day (transfer fee waived). Stamp is ₦50 from ₦10,000 and is never free.',
      'After free volume: Paystack band (₦10/₦25/₦50) + ₦25 Ƀucks fee + Stamp when due. History shows Stamp, Fee, or Stamp + Fee.',
      HAND_OFF,
    ].join(' ')
  }

  if (/\bpin\b|forgot pin|reset pin|transaction pin/.test(q)) {
    return `Use Forgot PIN on the sign-in screen if you need a reset code by email. Keep your transaction PIN private. ${HAND_OFF}`
  }

  if (/ticket|event|check.?in|scan/.test(q)) {
    return `Tickets live under Tickets in the app. Open the event ticket QR for check-in. If a purchase did not show up, tell us the event name and time. ${HAND_OFF}`
  }

  if (/insufficient|balance|how much.*(have|left)/.test(q)) {
    return `Your Home balance is your spendable ɃU (1 ɃU = ₦1). Locked gifts are held until you spend them with a matching vendor. ${HAND_OFF}`
  }

  return null
}

async function openAiReply(userText: string, history: SupportMessage[]): Promise<string | null> {
  const key = optionalEnv('OPENAI_API_KEY')
  if (!key) return null
  const model = optionalEnv('OPENAI_SUPPORT_MODEL') || 'gpt-4o-mini'
  const recent = history.slice(-8).map((message) => ({
    role: message.from === 'user' ? ('user' as const) : ('assistant' as const),
    content: message.body,
  }))
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 280,
        messages: [
          {
            role: 'system',
            content: [
              'You are Ƀucks Assist, the in-app support helper for Ƀucks (1 ɃU = ₦1).',
              'Be brief, clear, and accurate. Do not invent account balances, transfer statuses, or refunds.',
              'Fees: bank receive is always free (full gross). Send-to-bank has ₦20,000 free daily volume (waives Paystack + ₦25 Bucks keep only). Stamp ₦50 from ₦10,000 is never free. After free volume: Paystack ₦10/₦25/₦50 + ₦25 Bucks + stamp when due. History labels: Stamp, Fee, or Stamp + Fee.',
              'If bank send fails, apologise, say ɃU is safe, suggest sending ɃU directly to the person by name, and mention bank sends may be under maintenance briefly.',
              'Always end by saying customer care can still reply in this chat.',
              'Never ask for PIN, BVN, OTP, or full card numbers.',
            ].join(' '),
          },
          ...recent,
          { role: 'user', content: userText },
        ],
      }),
    })
    const json = (await response.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>
    }
    const text = json.choices?.[0]?.message?.content?.trim()
    return text ? text.slice(0, 1800) : null
  } catch {
    return null
  }
}

/** Instant reply before a human Super Admin joins the thread. */
export async function draftSupportAiReply(
  userText: string,
  history: SupportMessage[],
): Promise<string> {
  const fromModel = await openAiReply(userText, history)
  if (fromModel) return fromModel
  const fromFaq = faqReply(userText)
  if (fromFaq) return fromFaq
  return [
    'Thanks — I’ve noted your message.',
    'While you wait, check Home for your balance and History for the latest move.',
    HAND_OFF,
  ].join(' ')
}
