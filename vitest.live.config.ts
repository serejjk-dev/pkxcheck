import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Real public APIs. Not part of `pnpm test` or CI: run with `pnpm test:live`.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['tests/live/**/*.live.test.ts'], environment: 'node', testTimeout: 120_000, hookTimeout: 120_000 },
})
