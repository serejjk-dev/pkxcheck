import { describe, expect, it } from 'vitest'
import { sha256 } from '@noble/hashes/sha2.js'
import { hexToBytes } from '@noble/hashes/utils.js'
import { OutScript, p2ms, p2pk, p2sh, p2wsh, Script } from '@scure/btc-signer'
import { addressTargets, keyTargets, type BtcTarget } from '@/core/btc/classify'
import { classifyScript, scriptToAddress } from '@/core/btc/script'
import { findReveal } from '@/core/btc/spend'
import { FAKE_SIG, hex, pubkey, pushes, spendTx, TXID_A } from '../../fixtures/btc'

const k1 = pubkey(1)
const k2 = pubkey(2)
const k3 = pubkey(3)
const keyT = keyTargets(hex(k1))

function byType(ts: BtcTarget[], type: string): BtcTarget {
  const t = ts.find((x) => x.type === type)
  if (!t) throw new Error(type)
  return t
}

/** The entered-address target for a P2SH or P2WSH output script. */
function scriptTarget(type: 'p2sh' | 'p2wsh', script: Uint8Array): BtcTarget {
  const t = addressTargets(type, scriptToAddress(script))[0]
  if (!t) throw new Error('no target')
  return t
}

describe('findReveal: single-key outputs', () => {
  it('P2PKH: public key is the last scriptSig push', () => {
    const t = byType(keyT, 'p2pkh')
    const tx = spendTx(TXID_A, [{ scriptsig: pushes(FAKE_SIG, k1), witness: [], prevoutScript: t.script }])
    expect(findReveal(t, tx)).toEqual({ txid: TXID_A, reveal: { kind: 'key', pubkey: hex(k1) } })
  })

  it('P2PKH: ignores a push that does not hash to the address', () => {
    const t = byType(keyT, 'p2pkh')
    const tx = spendTx(TXID_A, [{ scriptsig: pushes(FAKE_SIG, k2), witness: [], prevoutScript: t.script }])
    expect(findReveal(t, tx)).toBeNull()
  })

  it('P2WPKH: public key is the second witness item', () => {
    const t = byType(keyT, 'p2wpkh')
    const tx = spendTx(TXID_A, [{ scriptsig: '', witness: [hex(FAKE_SIG), hex(k1)], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'key', pubkey: hex(k1) })
  })

  it('P2SH-P2WPKH: key from the witness, checked against the script hash', () => {
    const t = byType(keyT, 'p2sh-p2wpkh')
    const redeem = OutScript.encode({ type: 'wpkh', hash: hexToBytes(byType(keyT, 'p2wpkh').script.slice(4)) })
    const tx = spendTx(TXID_A, [{ scriptsig: pushes(redeem), witness: [hex(FAKE_SIG), hex(k1)], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'key', pubkey: hex(k1) })
  })

  it('skips inputs that spend other outputs', () => {
    const t = byType(keyT, 'p2wpkh')
    const other = byType(keyTargets(hex(k2)), 'p2wpkh')
    const tx = spendTx(TXID_A, [{ scriptsig: '', witness: [hex(FAKE_SIG), hex(k2)], prevoutScript: other.script }])
    expect(findReveal(t, tx)).toBeNull()
  })

  it('P2PK and P2TR: the paying transaction is the proof', () => {
    for (const type of ['p2pk', 'p2tr']) {
      const t = byType(keyT, type)
      expect(findReveal(t, spendTx(TXID_A, [], ['00', t.script]))).toEqual({ txid: TXID_A, reveal: { kind: 'output' } })
      expect(findReveal(t, spendTx(TXID_A, [], ['00']))).toBeNull()
    }
  })
})

describe('findReveal: script outputs', () => {
  const ms = p2ms(2, [k1, k2, k3])

  it('P2SH multisig: M-of-N from the redeem script', () => {
    const sh = p2sh(ms)
    const t = scriptTarget('p2sh', sh.script)
    const tx = spendTx(TXID_A, [{ scriptsig: pushes(new Uint8Array(0), FAKE_SIG, FAKE_SIG, ms.script), witness: [], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'multisig', m: 2, n: 3 })
  })

  it('P2WSH multisig: M-of-N from the witness script', () => {
    const wsh = p2wsh(ms)
    const t = scriptTarget('p2wsh', wsh.script)
    const tx = spendTx(TXID_A, [{ scriptsig: '', witness: ['', hex(FAKE_SIG), hex(FAKE_SIG), hex(ms.script)], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'multisig', m: 2, n: 3 })
  })

  it('P2SH-P2WSH: the witness script behind the redeem program', () => {
    const wsh = p2wsh(ms)
    const sh = p2sh(wsh)
    const t = scriptTarget('p2sh', sh.script)
    const tx = spendTx(TXID_A, [
      { scriptsig: pushes(wsh.script), witness: ['', hex(FAKE_SIG), hex(FAKE_SIG), hex(ms.script)], prevoutScript: t.script },
    ])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'multisig', m: 2, n: 3 })
  })

  it('P2SH-P2WPKH entered as a plain P2SH address: the key', () => {
    const t = scriptTarget('p2sh', hexToBytes(byType(keyT, 'p2sh-p2wpkh').script))
    const redeem = hexToBytes(byType(keyT, 'p2wpkh').script)
    const tx = spendTx(TXID_A, [{ scriptsig: pushes(redeem), witness: [hex(FAKE_SIG), hex(k1)], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'key', pubkey: hex(k1) })
  })

  it('P2WSH with a single-key script', () => {
    const inner = p2pk(k2)
    const t = scriptTarget('p2wsh', p2wsh(inner).script)
    const tx = spendTx(TXID_A, [{ scriptsig: '', witness: [hex(FAKE_SIG), hex(inner.script)], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'key', pubkey: hex(k2) })
  })

  it('P2WSH with a script it does not interpret: counts the keys', () => {
    // <k1> CHECKSIGVERIFY <k2> CHECKSIG: two keys, not a template we read.
    const inner = Script.encode([k1, 'CHECKSIGVERIFY', k2, 'CHECKSIG'])
    const t = scriptTarget('p2wsh', OutScript.encode({ type: 'wsh', hash: sha256(inner) }))
    const tx = spendTx(TXID_A, [{ scriptsig: '', witness: [hex(FAKE_SIG), hex(FAKE_SIG), hex(inner)], prevoutScript: t.script }])
    expect(findReveal(t, tx)?.reveal).toEqual({ kind: 'unknown-script', pubkeyCount: 2 })
  })

  it('rejects a witness script that does not hash to the address', () => {
    const t = scriptTarget('p2wsh', p2wsh(ms).script)
    const tx = spendTx(TXID_A, [{ scriptsig: '', witness: [hex(FAKE_SIG), hex(p2pk(k1).script)], prevoutScript: t.script }])
    expect(findReveal(t, tx)).toBeNull()
  })

  it('rejects a redeem script that does not hash to the address', () => {
    const t = scriptTarget('p2sh', p2sh(ms).script)
    const tx = spendTx(TXID_A, [{ scriptsig: pushes(FAKE_SIG, p2pk(k1).script), witness: [], prevoutScript: t.script }])
    expect(findReveal(t, tx)).toBeNull()
  })
})

describe('classifyScript', () => {
  it('reads P2PK, multisig, and counts keys in anything else', () => {
    expect(classifyScript(p2pk(k1).script)).toEqual({ type: 'single-key', pubkey: hex(k1) })
    expect(classifyScript(p2ms(1, [k1, k2]).script)).toEqual({ type: 'multisig', m: 1, n: 2 })
    expect(classifyScript(Script.encode(['RETURN']))).toEqual({ type: 'unknown', pubkeyCount: 0 })
    expect(classifyScript(new Uint8Array([0x4c]))).toEqual({ type: 'unknown', pubkeyCount: 0 })
  })
})
