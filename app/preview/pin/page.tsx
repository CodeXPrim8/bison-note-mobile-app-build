'use client'

import { useState } from 'react'
import { PinPadModal } from '@/components/pin-pad-modal'
import type { PinTipKind } from '@/lib/auth/pin-tips'

export default function PinPreviewPage() {
  const [kind, setKind] = useState<PinTipKind>('unlock')
  const [open, setOpen] = useState(true)
  const [key, setKey] = useState(0)

  function show(next: PinTipKind) {
    setKind(next)
    setKey((value) => value + 1)
    setOpen(true)
  }

  return (
    <div className="min-h-dvh bg-[#07101f] text-white">
      {/* Match the live app column so the PIN overlay lines up with real usage */}
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-6">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-300">Preview</p>
        <h1 className="mt-2 text-2xl font-bold">PIN pad</h1>
        <p className="mt-2 text-sm text-white/65">
          Same width as the app (`max-w-md`). Use the buttons to switch unlock vs transaction tips.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => show('unlock')}
            className="rounded-full bg-[#2f7bff] px-4 py-2 text-sm font-semibold"
          >
            Unlock PIN
          </button>
          <button
            type="button"
            onClick={() => show('transaction')}
            className="rounded-full bg-amber-500 px-4 py-2 text-sm font-semibold text-neutral-950"
          >
            Transaction PIN
          </button>
        </div>
        <p className="mt-auto pt-8 text-center text-xs text-white/40">App column · phone-shaped</p>
      </div>

      <PinPadModal
        key={`${kind}-${key}`}
        open={open}
        tipKind={kind}
        title={kind === 'unlock' ? 'Unlock Ƀucks' : 'Confirm send'}
        details={
          kind === 'transaction'
            ? {
                recipient: 'STEPHEN IWEWEZINEM',
                bankName: 'OPay',
                bankCode: '999992',
                accountNumber: '8123454911',
                amount: '₦100.00',
                amountHint: 'You pay Ƀ 100',
              }
            : null
        }
        biometric={false}
        forgotHref={kind === 'unlock' ? '/login?forgot=1' : null}
        onClose={() => setOpen(false)}
        onSubmit={async () => {
          setOpen(false)
        }}
      />
    </div>
  )
}
