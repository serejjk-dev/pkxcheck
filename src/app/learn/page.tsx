import type { Metadata } from 'next'
import { NO_ONE } from '@/features/check/copy'
import { A, Code, P, Section, Sources, TextPage } from '@/ui/Prose'

export const metadata: Metadata = {
  title: 'Learn',
  description: 'Short answers on public key exposure, quantum computers and what moving funds does. Each with its sources.',
}

export default function LearnPage() {
  return (
    <TextPage title="Learn" lead="Short answers, each with the primary sources it rests on.">
      <Section id="exposure" title="What does public key exposure mean?">
        <P>
          Every Bitcoin and EVM wallet has a private key and a public key. Most address types show only a hash of the public key. The
          public key itself goes on-chain when you spend from the address. Some Bitcoin output types show it from the start: pay to
          public key (P2PK), bare multisig and Taproot (<Code>bc1p</Code>).
        </P>
        <P>
          PKX checks which of your addresses are already in that state. See <A href="/method">Method</A> for the rules per address
          type.
        </P>
        <Sources ids={['bip141', 'bip341', 'bip360']} />
      </Section>

      <Section id="why" title="Why does a visible public key matter?">
        <P>
          Shor’s algorithm, run on a large enough quantum computer, computes a private key from its public key. A hash gives it
          nothing to work on. BIP-360 calls an attack on keys that sit exposed on-chain a long exposure attack, and expects it to be
          the first kind of quantum attack on Bitcoin, because the attacker has as much time as the key stays exposed.
        </P>
        <Sources ids={['shor', 'bip360']} />
      </Section>

      <Section id="today" title="Can anyone do that today?">
        <P>No public attack that recovers a secp256k1 private key from its public key has been shown.</P>
        <P>
          On 2 December 2026, ONCD, NSA and CISA said that US AI companies had disclosed discoveries that affect the security of
          some cryptography in use. Their assessment, made with those companies, is that this is not an immediate and widespread
          threat. The statement doesn’t name the algorithms. In October 2026, NIST published its plan for moving from
          quantum-vulnerable algorithms to post-quantum ones.
        </P>
        <Sources ids={['jointStatement', 'nistIr8547']} />
      </Section>

      <Section id="move" title="What does moving my funds do?">
        <P>
          Moving funds to a new, never-used address takes them away from a key that is already public, out of reach of a long
          exposure attack. When you later spend from the new address, its key appears while the transaction waits to be confirmed.
          BIP-360 calls an attack in that window a short exposure attack; it needs a faster quantum computer.
        </P>
        <P>So moving funds lowers the risk; it doesn’t remove it.</P>
        <Sources ids={['bip360']} />
      </Section>

      <Section id="bip-360" title="What is BIP-360 (P2MR)?">
        <P>
          BIP-360 proposes a new Bitcoin output type, Pay-to-Merkle-Root (P2MR). It works like Taproot without the key path, so it
          doesn’t expose a key while coins sit in it. Its status is Draft: it isn’t part of Bitcoin’s rules, so there is no P2MR
          address to move to yet. Even if adopted, it covers long exposure only; the authors note that short exposure may need
          post-quantum signatures.
        </P>
        <Sources ids={['bip360']} />
      </Section>

      <Section id="evm" title="Why does one EVM transaction reveal the key on every network?">
        <P>
          A transaction carries a signature, and the sender’s public key is recovered from that signature: that’s how nodes know who
          sent it. The same key controls the same address on Ethereum, Base, Arbitrum, Optimism, BNB Chain and Polygon, so one sent
          transaction on any of them shows the key for all. Setting up an EIP-7702 delegation also takes a signature from the
          account’s key.
        </P>
        <Sources ids={['yellowPaper', 'eip7702']} />
      </Section>

      <Section id="inputs" title="Why doesn’t PKX take a seed, a private key or an xpub?">
        <P>
          The check needs only public data. A seed phrase or a private key gives full control of the funds, so PKX clears it from
          the field and never sends it anywhere. An xpub reveals every address in a wallet, so PKX asks for single addresses
          instead.
        </P>
      </Section>

      <Section id="help" title="Someone offers to protect my wallet from quantum computers">
        <P>{NO_ONE}</P>
        <P>Move funds yourself, in your own wallet, to an address you created and checked on your own device.</P>
      </Section>
    </TextPage>
  )
}
