import type { Metadata } from 'next'
import { ESPLORA_ENDPOINTS, EVM_RPC } from '@/config/endpoints'
import { REVEAL_RULE, type BtcOutputType } from '@/core/btc/classify'
import { EVM_NETWORKS } from '@/core/evm/chains'
import { MAX_ENTRIES } from '@/core/input/parse'
import type { Verdict } from '@/core/types'
import { MAX_PROOF_PAGES } from '@/data/checkBtc'
import { CONFIRMED_PAGE_SIZE } from '@/data/esplora'
import { LIMITS, PRIVACY_NOTE, TOKENS_NOT_COUNTED } from '@/features/check/copy'
import { outputTypeLabel } from '@/features/check/model'
import { A, Code, Note, P, Section, Sources, Table, TextPage } from '@/ui/Prose'
import { EVM_EMPTY_LABEL, StatusMark, VERDICT_LABEL } from '@/ui/StatusMark'

export const metadata: Metadata = {
  title: 'Method',
  description: 'How PKX decides whether a public key is visible on-chain, address type by address type, and what it can’t see.',
}

const VERDICT_MEANING: Record<Verdict, string> = {
  EXPOSED_FUNDED: 'The key is visible on-chain and funds are still under it.',
  EXPOSED_EMPTY: `The key is visible on-chain; no funds are left under it. For EVM: “${EVM_EMPTY_LABEL}”, because tokens are not counted.`,
  NOT_REVEALED: 'In the data we checked, the key hasn’t appeared on-chain.',
  INCONCLUSIVE: 'We can’t decide: a script or contract we can’t read, or some lookups failed.',
  ERROR: 'We got no data. A failed lookup never turns into “Not revealed on-chain”.',
}

const VERDICTS = Object.keys(VERDICT_LABEL) as Verdict[]

const LOOKS_LIKE: Record<BtcOutputType, string> = {
  p2pk: 'no address; early coins, such as the genesis block’s',
  p2tr: 'bc1p…',
  p2pkh: '1…',
  p2wpkh: 'bc1q…, 42 characters',
  'p2sh-p2wpkh': '3…',
  p2sh: '3…',
  p2wsh: 'bc1q…, 62 characters',
}

const WHEN: Record<(typeof REVEAL_RULE)[BtcOutputType], string> = {
  immediately: 'From the start: the output itself contains the key',
  'after-spend': 'At the first spend: the spend carries the key',
  'script-after-spend': 'At the first spend: the spend reveals the script and the keys in it',
}

const TYPE_ORDER: readonly BtcOutputType[] = ['p2pk', 'p2tr', 'p2pkh', 'p2wpkh', 'p2sh-p2wpkh', 'p2sh', 'p2wsh']

const host = (url: string) => new URL(url).host

export default function MethodPage() {
  return (
    <TextPage
      title="Method"
      lead="How PKX decides whether the public key behind an address is visible on-chain, and where that decision stops."
    >
      <Section id="input" title="What you can check">
        <P>
          Bitcoin addresses (<Code>1…</Code>, <Code>3…</Code>, <Code>bc1q…</Code>, <Code>bc1p…</Code>), Bitcoin public keys (66 or 130
          hex characters) and EVM addresses (<Code>0x…</Code>). Up to {MAX_ENTRIES} at a time. Seeds, private keys and anything that
          looks like one are cleared before they are read. Extended public keys (xpub) are refused: they reveal every address of a
          wallet.
        </P>
      </Section>

      <Section id="statuses" title="Statuses">
        <Table
          caption="Statuses and what they mean"
          head={['Status', 'Meaning']}
          rows={VERDICTS.map((v) => [<StatusMark key={v} verdict={v} />, VERDICT_MEANING[v]])}
        />
        <Note>Every status shows a color, a shape and a label. None of them means “safe”: they describe what is visible on-chain.</Note>
      </Section>

      <Section id="bitcoin" title="Bitcoin: when the key becomes visible">
        <Table
          caption="Bitcoin output types and when their key becomes visible"
          head={['Type', 'Looks like', 'Key visible']}
          rows={TYPE_ORDER.map((t) => [outputTypeLabel(t), LOOKS_LIKE[t], WHEN[REVEAL_RULE[t]]])}
        />
        <P>
          A spend counts as soon as it is in the mempool: an unconfirmed transaction already shows the key. Balances are the
          funded sum minus the spent sum, confirmed and unconfirmed, in satoshis.
        </P>
        <Sources ids={['bip360', 'bip16', 'bip141', 'bip341']} />
      </Section>

      <Section id="siblings" title="Other addresses of the same key">
        <P>
          A legacy (P2PKH), a native SegWit (P2WPKH) and a nested SegWit (P2SH-P2WPKH) address of one compressed key all carry the
          same key hash. A spend from any of them shows the key for all three, so PKX checks all three and counts their funds
          together.
        </P>
        <P>
          Once a spend shows the key, PKX also checks two separate outputs built from it: the bare P2PK output and the BIP-86
          Taproot address. For an uncompressed key it checks only P2PKH and P2PK; wallets don’t use uncompressed keys with SegWit or
          Taproot.
        </P>
        <P>
          A bare P2PK output can’t be found from an address, because no index links a key hash to its key. Paste the public key to
          include it.
        </P>
        <Sources ids={['bip141', 'bip86']} />
      </Section>

      <Section id="proof" title="Proof">
        <P>
          For a revealed key, PKX shows the transaction that revealed it. It searches the address history newest first, up to{' '}
          {MAX_PROOF_PAGES} pages of {CONFIRMED_PAGE_SIZE} confirmed transactions. If the transaction is older than that, the status
          stays the same and the result says “proof not loaded”.
        </P>
      </Section>

      <Section id="scripts" title="Script addresses and multisig">
        <P>
          A P2SH or P2WSH address shows nothing about its keys until it spends. A spend reveals the script. PKX reads single-key
          scripts, nested SegWit and standard M-of-N multisig. A multisig script lists all of its keys, so all of them are public
          after one spend; with M above 1, one key alone can’t spend. Any other script gets “Can’t tell”, with the number of keys it
          contains.
        </P>
      </Section>

      <Section id="evm" title="EVM networks">
        <P>For every EVM address PKX asks each of {EVM_NETWORKS.map((n) => n.name).join(', ')} for its code, nonce and balance.</P>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-base marker:text-muted">
          <li>
            Code <Code>0xef0100…</Code>: an EIP-7702 delegation, which the account’s key signed. The key is visible.
          </li>
          <li>Other code: a contract account. “Can’t tell”: risk depends on its owner keys. A contract’s nonce says nothing about a key.</li>
          <li>No code and at least one sent transaction on any network: the key is visible, on every network.</li>
          <li>No transactions anywhere: “Not revealed on-chain”, with two caveats below.</li>
        </ol>
        <P>
          Off-chain signatures (permits, orders, logins) can also reveal a key. We can’t see those. An address with no
          transactions may also be a smart-contract wallet that hasn’t been deployed yet.
        </P>
        <P>
          Balances are native coins only ({[...new Set(EVM_NETWORKS.map((n) => n.symbol))].join(', ')}). {TOKENS_NOT_COUNTED}.
        </P>
        <Sources ids={['yellowPaper', 'eip7702', 'eip161']} />
      </Section>

      <Section id="limits" title="What PKX can’t see">
        <P>{LIMITS}</P>
        <P>
          Results come from public servers at the moment you check. A server that answers wrongly can mislead the check; PKX uses two
          Bitcoin explorers and two or more RPC operators per EVM network, and validates every answer, but can’t verify the
          chain itself.
        </P>
      </Section>

      <Section id="sources" title="Where the data comes from">
        <P>{PRIVACY_NOTE}</P>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>
            Bitcoin: {ESPLORA_ENDPOINTS.map(host).join(', ')}
          </li>
          {EVM_NETWORKS.map((n) => (
            <li key={n.id}>
              {n.name}: {EVM_RPC[n.id].map(host).join(', ')}
            </li>
          ))}
        </ul>
        <Note>
          The browser can reach only these hosts: the Content Security Policy lists nothing else. See <A href="/privacy">Privacy</A>.
        </Note>
      </Section>
    </TextPage>
  )
}
