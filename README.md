# PKX: Public Key Exposure Check

Checks whether the public key behind your Bitcoin and EVM addresses is already visible on-chain, and what to do about it.
Public data only: addresses or public keys. Never a seed phrase or private key.

Site: [pkxcheck.com](https://pkxcheck.com) · Method: [/method](https://pkxcheck.com/method) · Sources: [/learn](https://pkxcheck.com/learn)

## What it checks

- **Bitcoin** addresses (`1…`, `3…`, `bc1q…`, `bc1p…`) and public keys. P2PK and Taproot show their key from the start;
  P2PKH, P2WPKH and nested SegWit show it at the first spend; P2SH and P2WSH reveal their script at the first spend.
  Addresses that share a key hash are checked together; a key found in a spend is also checked as P2PK and BIP-86 Taproot.
  The revealing transaction is shown as proof.
- **EVM** addresses on Ethereum, Base, Arbitrum, Optimism, BNB Chain and Polygon: one sent transaction or an EIP-7702
  delegation on any network shows the key on all of them. Native balances only; tokens are not counted.
- Up to 20 addresses at a time, with a plan per address and a share image that holds counts only.

A failed lookup never turns into "Not revealed on-chain". The words "safe" and "secure" never appear in a result.

## What it can't see

Signed messages and other off-chain signatures (permits, orders, logins), spends on Bitcoin forks, and key leaks outside
the chain. A bare P2PK output can't be found from an address; paste the public key to include it. Results come from public
servers at the moment you check.

## Privacy

The check runs in your browser. Your browser queries public block explorers directly; they can see your IP and the
addresses you check. PKX has no backend, no accounts, no cookies, no analytics and no third-party scripts. Addresses never
go into the URL, browser storage or logs. A strict Content Security Policy, generated at build time, lets the page talk only
to the hosts in `src/config/endpoints.ts`. Details: [/privacy](https://pkxcheck.com/privacy).

## Run locally

Requires pnpm (version pinned in `package.json`, available through corepack). pnpm downloads the pinned Node version
(`devEngines` in `package.json`) for the project; your global Node is not used.

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev          # http://localhost:3000
pnpm build        # static site in out/, with out/_headers and out/_redirects
pnpm test         # unit tests, no network
pnpm test:live    # against mempool.space, blockstream.info and the EVM RPCs (not run in CI)
pnpm test:e2e     # browser tests on out/ with mocked APIs (after pnpm build)
pnpm perf         # LCP, CLS, blocking time under mobile throttling (after pnpm build)
node scripts/serve-out.ts   # serve out/ with the production headers on http://localhost:4173
```

Browsers for the browser tests install into the project: `PLAYWRIGHT_BROWSERS_PATH=0 pnpm exec playwright install chromium-headless-shell`.

## Self-host with your own nodes

The public build has no field for a custom node: its Content Security Policy allows only the listed hosts. To use your own
Esplora instance or EVM RPC, build your own copy with the endpoints replaced:

```sh
PKX_ESPLORA="https://esplora.example/api" \
PKX_EVM_RPC="ethereum=https://eth.example base=https://base.example" \
pnpm build
```

- `PKX_ESPLORA`: space-separated Esplora API base URLs, tried in order. Replaces mempool.space and blockstream.info.
- `PKX_EVM_RPC`: space-separated `network=url` pairs (`ethereum`, `base`, `arbitrum`, `optimism`, `bnb`, `polygon`).
  Listed networks use only your URLs; the others keep the public list. Repeat a network to give fallbacks.
- URLs must be plain `https://` (put a local node behind a TLS proxy); anything else fails the build. EVM endpoints must allow
  CORS from your site's origin and accept JSON-RPC batch requests.
- The Content Security Policy in `out/_headers` then lists exactly these hosts, and `/method` shows them.
  `PKX_EXTRA_CONNECT_SRC` (space-separated origins) adds further hosts to the policy if you need them.

Serve `out/` with a host that applies `_headers` (Cloudflare Workers static assets does), or copy the policy into your own
server config.

## Deploy (Cloudflare Workers Builds)

The site is an assets-only Worker (`wrangler.jsonc`). Connect the GitHub repository in the Cloudflare dashboard
(Workers & Pages → Create → Import a repository) and set:

| Setting | Value |
|---|---|
| Build command | `pnpm build` |
| Deploy command | `npx wrangler@4.169.1 deploy` |
| Root directory | `/` |
| Build variable (production) | `PKX_RELEASE=1`: the build fails while an enabled value in `src/config/monetization.config.ts` is still a dummy (all 1s) |

Node comes from `.node-version` and pnpm from `packageManager` in `package.json`. The Worker name must be `pkx`, as in
`wrangler.jsonc`. No secrets are needed. Keep the Wrangler version pinned in the deploy command.

`/design` (the component gallery) is built only with `PKX_DESIGN=1` and is not part of the production site.
`/support` (donations) is built only when `blocks.donations` is true in `src/config/monetization.config.ts`; it is off.

## Report a problem

Wrong result or bug: open an issue (issues are public; leave out addresses you don't want to publish).
Security issue: report it privately, see [SECURITY.md](SECURITY.md).

## License

[PolyForm Shield 1.0.0](LICENSE.md). The code is public so anyone can check what PKX does. You may read it, run it,
change it and self-host it for your own use; you may not use it to provide a product that competes with PKX.
Reference guides under `.claude/skills/` keep their own licenses (see `.claude/skills/SOURCES.md`).
