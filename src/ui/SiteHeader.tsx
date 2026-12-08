import Link from 'next/link'
import { SITE } from '@/config/site'
import { Logo } from './Logo'

export function SiteHeader() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 max-w-wide items-center justify-between px-4 sm:px-6">
        <Link href="/" aria-label="PKX home" className="rounded-sm">
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5 text-sm text-muted">
          <Link className="hover:text-text" href="/method">Method</Link>
          <Link className="hover:text-text" href="/learn">Learn</Link>
          <Link className="hover:text-text" href="/privacy">Privacy</Link>
          <a className="hover:text-text" href={SITE.repoUrl} rel="noreferrer">GitHub</a>
        </nav>
      </div>
    </header>
  )
}
