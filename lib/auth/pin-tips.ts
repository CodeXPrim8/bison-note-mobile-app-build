export type PinTipKind = 'unlock' | 'transaction'

export type PinTipIcon = 'eye' | 'lock' | 'shield' | 'userCheck' | 'alert' | 'scan'

export type PinSecurityTip = {
  text: string
  icon: PinTipIcon
}

const UNLOCK_TIPS: PinSecurityTip[] = [
  {
    text: 'Please don’t share your PIN with anyone. Make sure nobody’s looking.',
    icon: 'eye',
  },
  {
    text: 'Keep your PIN private — Ƀucks will never ask for it in a call or message.',
    icon: 'shield',
  },
  {
    text: 'Glance around before you unlock. A private moment keeps your wallet safer.',
    icon: 'eye',
  },
  {
    text: 'Your PIN is your key. Treat it like cash in your pocket.',
    icon: 'lock',
  },
  {
    text: 'If someone is nearby, wait a moment — then unlock when you’re alone.',
    icon: 'alert',
  },
]

const TRANSACTION_TIPS: PinSecurityTip[] = [
  {
    text: 'Please double-check this transaction. Make sure the name matches who you mean to send to.',
    icon: 'userCheck',
  },
  {
    text: 'Pause for a second — confirm the amount and the recipient before you continue.',
    icon: 'scan',
  },
  {
    text: 'Sending ɃU is instant. Verify the account name looks right.',
    icon: 'userCheck',
  },
  {
    text: 'If something feels off, cancel and check the details again.',
    icon: 'alert',
  },
  {
    text: 'Cross-check the name carefully. Once confirmed, this can’t be undone easily.',
    icon: 'shield',
  },
]

export function pinSecurityTips(kind: PinTipKind): PinSecurityTip[] {
  return kind === 'unlock' ? UNLOCK_TIPS : TRANSACTION_TIPS
}

/** Pick one tip for this open — stable for the life of the modal session. */
export function pickPinSecurityTip(kind: PinTipKind, salt = Date.now()): PinSecurityTip {
  const tips = pinSecurityTips(kind)
  const index = Math.abs(Math.floor(salt) % tips.length)
  return tips[index] ?? tips[0]
}
