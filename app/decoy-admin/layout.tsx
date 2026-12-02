import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Ƀucks Admin Portal',
  description: 'Ƀucks platform administration console',
  robots: { index: false, follow: false, nocache: true },
}

export default function DecoyAdminLayout({ children }: { children: React.ReactNode }) {
  return children
}
