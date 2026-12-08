import type { Metadata } from 'next'
import { isPlaceholder, monetization } from '@/config/monetization.config'
import { Address } from '@/ui/Address'
import { Notice } from '@/ui/Notice'
import { Note, P, Section, TextPage } from '@/ui/Prose'
import { TooltipProvider } from '@/ui/primitives/Tooltip'

export const metadata: Metadata = {
  title: 'Support PKX',
  description: 'PKX is free, without ads or tracking. Donations keep it that way.',
}


function Target({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-line pb-4">
      <p className="text-sm text-muted">{label}</p>
      {/* A placeholder is shown as plain text: nothing to copy into a wallet. */}
      {isPlaceholder(value) ? (
        <p className="font-mono text-base break-all text-muted" translate="no">
          {value}
        </p>
      ) : (
        <Address value={value} full className="text-base" />
      )}
      <Note>{note}</Note>
    </div>
  )
}

export default function SupportPage() {
  const d = monetization.donations
  const placeholder = [d.btc, d.lightning, d.evm].some(isPlaceholder)
  return (
    <TextPage title="Support PKX" lead="PKX is free, with no ads, accounts or tracking. Donations pay for its upkeep.">
      {placeholder && (
        <Notice tone="error" title="Donations aren’t set up yet.">
          These are placeholders, not addresses. Don’t send anything.
        </Notice>
      )}
      <Section id="donate" title="Donate">
        <TooltipProvider>
          <div className="flex flex-col gap-4">
            <Target label="Bitcoin" value={d.btc} note="Check the address in your wallet before you send." />
            <Target label="Lightning" value={d.lightning} note="A Lightning address: paste it into a Lightning wallet." />
            <Target label="EVM" value={d.evm} note="Same address on Ethereum, Base, Arbitrum, Optimism, BNB Chain and Polygon." />
          </div>
        </TooltipProvider>
        <P>Donations never change a result. PKX doesn’t know who donated.</P>
      </Section>
    </TextPage>
  )
}
