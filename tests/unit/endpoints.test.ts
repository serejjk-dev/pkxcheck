import { describe, expect, it } from 'vitest'
import { esploraFrom, evmRpcFrom, PUBLIC_ESPLORA, PUBLIC_EVM_RPC } from '@/config/endpoints'

describe('self-host endpoints', () => {
  it('uses the public lists by default', () => {
    expect(esploraFrom(undefined)).toBe(PUBLIC_ESPLORA)
    expect(evmRpcFrom('')).toEqual(PUBLIC_EVM_RPC)
  })

  it('replaces the Esplora list, in order, trailing slash dropped', () => {
    expect(esploraFrom('https://a.example/api/ https://b.example/api')).toEqual(['https://a.example/api', 'https://b.example/api'])
  })

  it('replaces only the listed EVM networks', () => {
    const r = evmRpcFrom('ethereum=https://eth.example base=https://b1.example base=https://b2.example')
    expect(r.ethereum).toEqual(['https://eth.example'])
    expect(r.base).toEqual(['https://b1.example', 'https://b2.example'])
    expect(r.polygon).toBe(PUBLIC_EVM_RPC.polygon)
  })

  it('fails the build on anything but a plain https URL or a known network', () => {
    for (const bad of ['http://a.example', 'https://u:p@a.example', 'https://a.example/?k=1', 'not a url']) {
      expect(() => esploraFrom(bad)).toThrow(/PKX_ESPLORA/)
    }
    expect(() => evmRpcFrom('solana=https://a.example')).toThrow(/PKX_EVM_RPC/)
    expect(() => evmRpcFrom('https://a.example')).toThrow(/PKX_EVM_RPC/)
  })
})
