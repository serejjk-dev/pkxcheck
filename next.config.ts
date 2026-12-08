import type { NextConfig } from 'next'
import { monetization } from './src/config/monetization.config'

// Static export: no Next.js server at request time. Headers (CSP) and /go/* redirects
// are generated after the build by scripts/postbuild.ts into out/_headers and out/_redirects.
const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  // Optional pages live in page.<flag>.tsx and exist only when their flag is on:
  // /design (component gallery) with PKX_DESIGN=1, never in production;
  // /support (donations) when monetization.blocks.donations is true.
  pageExtensions: [
    'tsx',
    'ts',
    ...(process.env.PKX_DESIGN === '1' ? ['design.tsx'] : []),
    ...(monetization.blocks.donations ? ['donations.tsx'] : []),
  ],
  // Self-host endpoints (src/config/endpoints.ts), inlined into the client bundle at build time.
  env: {
    PKX_ESPLORA: process.env.PKX_ESPLORA ?? '',
    PKX_EVM_RPC: process.env.PKX_EVM_RPC ?? '',
  },
}

export default nextConfig
