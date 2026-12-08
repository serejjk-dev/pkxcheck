import type { Metadata } from 'next'
import { SITE } from '@/config/site'
import { A, P, Section, TextPage } from '@/ui/Prose'

export const metadata: Metadata = {
  title: 'Report a problem',
  description: 'Report a wrong result or a security issue in PKX.',
}

export default function ReportPage() {
  return (
    <TextPage title="Report a problem" lead="Tell us about a wrong result, a broken page or a security issue.">
      <Section id="wrong-result" title="A wrong result or a bug">
        <P>
          Open an issue on <A href={`${SITE.repoUrl}/issues/new`}>GitHub</A>. Say which address type you checked (for example
          native SegWit, Taproot or an EVM account), the status you got and the one you expected. Issues are public: include an
          address only if you are fine with everyone seeing it next to your report.
        </P>
        <P>Check the address on a block explorer first: a result is only as good as the public data at that moment.</P>
      </Section>

      <Section id="security" title="A security issue">
        <P>
          If something could expose addresses, reach a host that isn’t listed on <A href="/method#sources">Method</A>, or get past
          the seed and key check, report it privately through{' '}
          <A href={`${SITE.repoUrl}/security/advisories/new`}>GitHub’s private vulnerability reporting</A>. Please don’t open a
          public issue for it.
        </P>
      </Section>

      <Section id="never" title="What we never ask for">
        <P>
          We never ask for a seed phrase, a private key or a wallet file, and never ask you to move funds anywhere. Anyone who
          does, in PKX’s name or not, is a thief.
        </P>
      </Section>
    </TextPage>
  )
}
