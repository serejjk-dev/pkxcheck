# Release checklist

Steps marked **owner** are outward-facing or irreversible and are done by the owner.

## Before the repository becomes public

- [ ] Business email: `business@pkxcheck.com` (`src/config/monetization.config.ts`). **owner** Create that mailbox once
      the domain is bought.
- [ ] Donations are off (`blocks.donations: false`): `/support` is not built or linked, and a release needs no wallets.
      The donation targets are dummy values made of 1s. To turn donations on later: set real BTC, Lightning and EVM
      targets, decide how BTC gets a new address per donation
      (BTCPay, or addresses derived from an xpub in the browser) so donors can't be linked to each other, then set
      `blocks.donations: true`. `PKX_RELEASE=1` then fails while a target is still all 1s.
- [ ] Licenses: done. `.claude/skills/frontend-design` Apache 2.0 and `web-interface-guidelines` MIT ship with their license
      files; the unlicensed guide is git-ignored. Project license: PolyForm Shield 1.0.0 (`LICENSE.md`): source is
      public for review, competing products are not allowed.
- [ ] Secret scan: done on 2026-12-08, no credentials in history. Public test vectors (BIP-32 xprv, BIP-39 phrase, the
      Bitcoin wiki example key) are labelled in `tests/fixtures/vectors.ts`; GitHub secret scanning may flag them.
- [ ] **owner** Make the repository public. Then enable **Private vulnerability reporting** (Settings → Security) and
      Dependabot alerts. The Report page and `security.txt` link to it.

## Domain and hosting

- [ ] **owner** Buy the domain. If it isn't `pkxcheck.com`, change `SITE.domain` in `src/config/site.ts` only.
- [ ] **owner** Cloudflare Workers Builds (see README "Deploy"): Worker `pkx`, build `pnpm build`, deploy
      `npx wrangler@4.169.1 deploy`, production build variable `PKX_RELEASE=1`.
- [ ] **owner** Add the domain to the Worker (Settings → Domains & Routes → Custom domain). Redirect `www` to the apex.
- [ ] After the first deploy, check on the live domain:
  - `curl -sI https://<domain>/` shows the CSP, HSTS and the other headers from `out/_headers`;
  - `/.well-known/security.txt`, `/robots.txt` and `/sitemap.xml` are served (Workers asset uploads of dot-folders are not
    confirmed in the docs);
  - `/design` and `/support` return 404; `/go/*` returns 404 while there are no partners;
  - one real check of a BTC and an EVM address works (CORS and CSP on the real origin);
  - Lighthouse in Chrome DevTools (incognito, mobile) on `/` and `/learn`.
- [ ] **owner** HSTS preload (`includeSubDomains; preload` and hstspreload.org) only once every subdomain serves HTTPS.
      It is hard to undo.

## After release

- [ ] Review `/learn` and `/method` facts and bump `LAST_REVIEWED` in `src/content/sources.ts` (BIP-360 status, US/NIST
      guidance). Re-run `pnpm test:live` monthly: public RPCs change.
- [ ] Renew `security.txt` (rebuilt on every deploy; expires one year after the build).
