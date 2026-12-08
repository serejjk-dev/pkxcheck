import type { Metadata } from 'next'
import { SITE } from '@/config/site'
import { PRIVACY_NOTE } from '@/features/check/copy'
import { A, P, Section, TextPage } from '@/ui/Prose'

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'Who sees the addresses you check with PKX, and what PKX keeps: nothing.',
}

export default function PrivacyPage() {
  return (
    <TextPage title="Privacy" lead="PKX keeps nothing. The check runs in your browser.">
      <Section id="who-sees" title="Who sees the addresses you check">
        <P>{PRIVACY_NOTE}</P>
        <P>
          Bitcoin addresses go to mempool.space, or to blockstream.info if the first doesn’t answer. EVM addresses go to public RPC
          servers for each network. The full list is on <A href="/method#sources">Method</A>. Those services have their own privacy
          policies.
        </P>
        <P>
          The PKX site itself only serves static files. It never receives the addresses you check. Like any web host, it sees your
          IP address and the pages you open.
        </P>
      </Section>

      <Section id="what-pkx-keeps" title="What PKX keeps">
        <ul className="flex list-disc flex-col gap-2 pl-5 text-base">
          <li>No accounts, no cookies, no analytics scripts, no third-party scripts.</li>
          <li>Addresses stay in the page’s memory. They are never put in the URL, browser storage or logs, and are gone when you close the tab.</li>
          <li>Requests to explorers send no cookies and no referrer, and skip the browser cache.</li>
          <li>The browser may connect only to the servers listed on Method; the site’s Content Security Policy blocks everything else.</li>
        </ul>
      </Section>

      <Section id="secrets" title="If you paste a seed or a private key">
        <P>
          PKX checks the text before anything else happens. A seed phrase, a private key or anything shaped like one is cleared
          from the field, never stored and never sent. Never paste it into any website. If you pasted it somewhere else, move your
          funds.
        </P>
      </Section>

      <Section id="more-privacy" title="Checking more privately">
        <P>
          Use a VPN or Tor to hide your IP address from the explorers, or build PKX against your own Bitcoin and Ethereum nodes. The{' '}
          <A href={SITE.repoUrl}>source code</A> includes the instructions.
        </P>
      </Section>
    </TextPage>
  )
}
