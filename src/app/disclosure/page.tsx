import type { Metadata } from 'next'
import { monetization } from '@/config/monetization.config'
import { P, Section, TextPage } from '@/ui/Prose'

export const metadata: Metadata = {
  title: 'Disclosure',
  description: 'Affiliate links, sponsors and how money is kept away from verdicts.',
}

export default function DisclosurePage() {
  const partners = monetization.partners.filter((p) => p.enabled)
  const { sponsor } = monetization.blocks
  return (
    <TextPage title="Disclosure" lead="How PKX is paid for, and what money never touches.">
      <Section id="now" title="Paid links and sponsors">
        {partners.length === 0 && !sponsor ? (
          <P>PKX has no affiliate links, sponsors or ads.</P>
        ) : (
          <>
            <P>PKX earns a commission if you buy through these links. They are marked as affiliate links wherever they appear.</P>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-base">
              {partners.map((p) => (
                <li key={p.slug}>{p.label}</li>
              ))}
            </ul>
          </>
        )}
      </Section>

      <Section id="rules" title="Rules">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-base">
          <li>Money never changes a status or an action plan.</li>
          <li>Paid links appear only after the action plan, never inside a result and never on a share image.</li>
          <li>Every paid link is marked and listed on this page.</li>
          <li>Checked addresses are never sold or used for ads.</li>
        </ul>
      </Section>
    </TextPage>
  )
}
