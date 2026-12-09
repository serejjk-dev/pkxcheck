import type { Metadata } from 'next'
import { isPlaceholder, monetization } from '@/config/monetization.config'
import { ApiRequestForm } from '@/features/business/ApiRequestForm'
import { Notice } from '@/ui/Notice'
import { A, P, Section, TextPage } from '@/ui/Prose'

export const metadata: Metadata = {
  title: 'PKX for business',
  description: 'Early access: key exposure checks for wallets, exchanges and treasuries.',
}

export default function BusinessPage() {
  const email = monetization.businessEmail
  const placeholder = isPlaceholder(email)
  return (
    <TextPage
      title="PKX for business"
      lead={
        <>
          <span className="mr-2 rounded-sm border border-line px-1.5 align-middle text-sm text-muted">Early access</span>
          None of this is a finished product. Tell us what you need.
        </>
      }
    >
      <Section id="offers" title="What we can build with you">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-base">
          <li>A check API: the same rules as this site, for your own systems and larger batches.</li>
          <li>An embeddable check for your wallet or site.</li>
          <li>A one-off exposure report for a treasury: a list of addresses in, a report per address out.</li>
        </ul>
        <P>
          The free check on this site stays free, without an account, whatever we build. See <A href="/disclosure">Disclosure</A>.
        </P>
      </Section>
      {placeholder ? (
        <Section id="contact" title="Contact">
          <Notice tone="error" title="The contact address isn’t set up yet.">
            <span className="font-mono" translate="no">
              {email}
            </span>{' '}
            is a placeholder.
          </Notice>
        </Section>
      ) : (
        <>
          <Section id="api-access" title="Request API access">
            <P>The API isn’t open yet. Tell us what you need, and we’ll write back when we can give you a key.</P>
            <ApiRequestForm to={email} />
          </Section>
          <Section id="contact" title="Contact">
            <P>
              For the embeddable check or a treasury report, write to <A href={`mailto:${email}`}>{email}</A> with your use case and the number
              of addresses.
            </P>
          </Section>
        </>
      )}
    </TextPage>
  )
}
