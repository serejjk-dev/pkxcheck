import Link from 'next/link'
import { monetization } from '@/config/monetization.config'
import { SITE } from '@/config/site'

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <nav aria-label="Footer" className="mx-auto flex max-w-wide flex-wrap gap-x-5 gap-y-2 px-4 py-6 text-sm text-muted sm:px-6">
        <Link className="hover:text-text" href="/method">Method</Link>
        <Link className="hover:text-text" href="/learn">Learn</Link>
        <Link className="hover:text-text" href="/privacy">Privacy</Link>
        <Link className="hover:text-text" href="/disclosure">Disclosure</Link>
        {monetization.blocks.donations && (
          <Link className="hover:text-text" href="/support">
            Support
          </Link>
        )}
        <Link className="hover:text-text" href="/business">Business</Link>
        <Link className="hover:text-text" href="/report">Report a problem</Link>
        <a className="hover:text-text" href={SITE.repoUrl} rel="noreferrer">Source code</a>
      </nav>
    </footer>
  )
}
