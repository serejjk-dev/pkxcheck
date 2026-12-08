import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import type { ReactNode } from 'react'
import { SITE } from '@/config/site'
import { SiteFooter } from '@/ui/SiteFooter'
import './globals.css'

// next/font downloads the files at build time and serves them from our own origin.
const sans = IBM_Plex_Sans({ weight: ['400', '500', '600'], subsets: ['latin'], display: 'swap', variable: '--font-plex-sans' })
const mono = IBM_Plex_Mono({ weight: ['400', '500'], subsets: ['latin'], display: 'swap', variable: '--font-plex-mono' })

export const metadata: Metadata = {
  title: `${SITE.name}: ${SITE.fullName}`,
  description: 'Check whether the public key of your Bitcoin and EVM addresses is already visible on-chain.',
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#101418' },
    { media: '(prefers-color-scheme: light)', color: '#f4f6f8' },
  ],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body className="min-h-dvh bg-bg text-text">
        <a href="#main" className="sr-only rounded-sm bg-text px-3 py-2 text-bg focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50">
          Skip to content
        </a>
        {children}
        <SiteFooter />
      </body>
    </html>
  )
}
