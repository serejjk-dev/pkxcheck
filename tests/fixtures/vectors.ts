// Test vectors copied verbatim from primary sources (fetched 2026-12-08).
// Anything not from a source below is generated in the tests themselves.

// https://raw.githubusercontent.com/bitcoin/bips/master/bip-0173.mediawiki#test-vectors
// https://raw.githubusercontent.com/bitcoin/bips/master/bip-0350.mediawiki#test-vectors
export const BIP173_P2WPKH_UPPER = 'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4'
export const BIP173_TESTNET_P2WSH = 'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7'
export const BIP350_P2TR = 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'
export const BIP350_V1_40_BYTES = 'bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kt5nd6y'
export const BIP350_V16 = 'BC1SW50QGDZ25J'
export const BIP350_V2 = 'bc1zw508d6qejxtdg4y5r3zarvaryvaxxpcs'
export const BIP350_TESTNET_P2TR = 'tb1pqqqqp399et2xygdj5xreqhjjvcmzhxw4aywxecjdzew6hylgvsesf3hn0c'

export const BECH32_BAD_CHECKSUM = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5' // BIP-173: Invalid checksum
export const BECH32_FOR_V1 = 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd' // BIP-350: Bech32 instead of Bech32m
export const BECH32M_FOR_V0 = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh' // BIP-350: Bech32m instead of Bech32
export const BECH32_INVALID_CHAR = 'bc1p38j9r5y49hruaue7wxjce0updqjuyyx0kh56v8s25huc6995vvpql3jow4' // BIP-350
export const BECH32_BAD_VERSION = 'BC130XLXVLHEMJA6C4DQV22UAPCTQUPFHLXM9H8Z3K2E72Q4K9HCZ7VQ7ZWS8R' // BIP-350
export const BECH32_PROGRAM_1_BYTE = 'bc1pw5dgrnzv' // BIP-350
export const BECH32_PROGRAM_41_BYTES =
  'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v8n0nx0muaewav253zgeav' // BIP-350
export const BECH32_V0_16_BYTES = 'BC1QR508D6QEJXTDG4Y5R3ZARVARYV98GJ9P' // BIP-173/350
export const BECH32_MIXED_CASE = 'tb1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vq47Zagq' // BIP-350
export const BECH32_EXCESS_PADDING = 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v07qwwzcrf' // BIP-350
export const BECH32_EMPTY_DATA = 'bc1gmk9yu' // BIP-173/350

// https://en.bitcoin.it/wiki/Invoice_address
export const WIKI_P2PKH = '1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2'
export const WIKI_P2SH = '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy'
export const WIKI_P2WPKH = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'

// https://raw.githubusercontent.com/ethereum/ERCs/master/ERCS/erc-55.md
export const EIP55_ALL_CAPS = ['0x52908400098527886E0F7030069857D2E4169EE7', '0x8617E340B3D01FA5F11F306F4090FD50E238070D']
export const EIP55_ALL_LOWER = ['0xde709f2102306220921060314715629080e2fb77', '0x27b1fdb04752bbc536007a920d24acb045561c26']
export const EIP55_NORMAL = [
  '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
  '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359',
  '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB',
  '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb',
]

// https://raw.githubusercontent.com/bitcoin/bips/master/bip-0032.mediawiki (test vector 1, chain m)
export const BIP32_XPUB =
  'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8'
export const BIP32_XPRV =
  'xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi'

// https://raw.githubusercontent.com/trezor/python-mnemonic/master/vectors.json (english)
export const BIP39_12 =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
export const BIP39_24 =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon art'

// https://en.bitcoin.it/wiki/Secp256k1 (quoting SEC 2): base point G
export const G_COMPRESSED = '0279BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798'
export const G_UNCOMPRESSED =
  '0479BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8'

// https://raw.githubusercontent.com/bitcoin/bips/master/bip-0084.mediawiki (m/84'/0'/0'/0/0)
export const BIP84_PUBKEY = '0330d54fd0dd420a6e5f8d3624f5f3482cae350f79d5f0753bf5beef9c2d91af3c'
export const BIP84_ADDRESS = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu'

// https://raw.githubusercontent.com/bitcoin/bips/master/bip-0049.mediawiki (m/49'/1'/0'/0/0, testnet;
// the script hash is network independent)
export const BIP49_PUBKEY = '03a1af804ac108a8a51782198c2d034b28bf90c8803f5a53f76276fa69a4eae77f'
export const BIP49_KEYHASH = '38971f73930f6c141d977ac4fd4a727c854935b3'
export const BIP49_SCRIPTHASH = '336caa13e08b96080a32b5d818d59b4ab3b36742'

// https://raw.githubusercontent.com/bitcoin/bips/master/bip-0086.mediawiki (m/86'/0'/0'/0/0)
export const BIP86_INTERNAL_KEY = 'cc8a4bc64d897bddc5fbc2f670f7a8ba0b386779106cf1223c6fc5d7cd6fc115'
export const BIP86_SCRIPT = '5120a60869f0dbcf1dc659c9cecbaf8050135ea9e8cdc487053f1dc6880949dc684c'
export const BIP86_ADDRESS = 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr'

// https://en.bitcoin.it/wiki/Technical_background_of_version_1_Bitcoin_addresses
export const WIKI_V1_PRIVATE_KEY = '18e14a7b6a307f426a94f8114701e7c8e774e7f9a47e2c2035db29a206321725'
export const WIKI_V1_PUBKEY = '0250863ad64a87ae8a2fe83c1af1a8403cb53f53e486d8511dad8a04887e5b2352'
export const WIKI_V1_HASH160 = 'f54a5851e9372b87810a8e60cdd2e7cfd80b6e31'
export const WIKI_V1_ADDRESS = '1PMycacnJaSqwwJqjawXBErnLsZ7RkXUAs'
