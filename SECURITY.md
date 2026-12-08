# Security

PKX runs in your browser and accepts only public data. It never needs, stores or sends a seed phrase or private key.

## Report a vulnerability

Report it privately through GitHub's private vulnerability reporting
(the repository's **Security** tab → **Report a vulnerability**). Please don't open a public issue.

Examples of what to report:

- a way for checked addresses to reach the URL, browser storage, logs or any host not listed in `src/config/endpoints.ts`;
- a way past the seed and private key detector (`src/core/input/detectSecret.ts`);
- a Content Security Policy bypass, a third-party script, or anything else that runs code PKX didn't ship;
- a result that says "Not revealed on-chain" when a lookup actually failed.

## What we never ask for

We never ask for a seed phrase, a private key or a wallet file, and never ask anyone to move funds.
