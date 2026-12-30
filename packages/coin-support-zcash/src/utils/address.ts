import { sha256 } from '@noble/hashes/sha2';
import { base58check } from '@scure/base';

import { concatBytes, hexToBytes } from '@noble/hashes/utils';
import { hash160 } from './hash';
import { decodeUnifiedAddress, hasOrchardReceiver } from './unifiedAddress';

const b58 = base58check(sha256);

// Mainnet only: the X1 app signs mainnet transactions only.
const P2PKH_PREFIX = hexToBytes('1cb8'); // t1...
const P2SH_PREFIX = hexToBytes('1cbd'); // t3...

export type ZcashAddressType = 'p2pkh' | 'p2sh' | 'unified';

const startsWith = (data: Uint8Array, prefix: Uint8Array) =>
  prefix.every((v, i) => data[i] === v);

/** scriptPubKey of a mainnet t1/t3 address; throws for anything else. */
export const transparentAddressToScript = (address: string): Uint8Array => {
  const payload = b58.decode(address);
  if (payload.length !== 22) throw new Error('Invalid transparent address');

  const hash = payload.slice(2);
  if (startsWith(payload, P2PKH_PREFIX)) {
    return concatBytes(
      new Uint8Array([0x76, 0xa9, 0x14]),
      hash,
      new Uint8Array([0x88, 0xac]),
    );
  }
  if (startsWith(payload, P2SH_PREFIX)) {
    return concatBytes(
      new Uint8Array([0xa9, 0x14]),
      hash,
      new Uint8Array([0x87]),
    );
  }
  throw new Error('Not a Zcash mainnet transparent address');
};

export const getAddressType = (
  address: string,
): ZcashAddressType | undefined => {
  if (address.startsWith('u1')) {
    return hasOrchardReceiver(address) ? 'unified' : undefined;
  }
  try {
    const script = transparentAddressToScript(address);
    return script.length === 25 ? 'p2pkh' : 'p2sh';
  } catch {
    return undefined;
  }
};

export const isShieldedAddress = (address: string) =>
  getAddressType(address) === 'unified';

/** 65-byte uncompressed secp256k1 key to its 33-byte compressed form. */
export const compressPublicKey = (publicKey: Uint8Array) => {
  if (publicKey.length === 33) return publicKey;
  if (publicKey.length !== 65 || publicKey[0] !== 0x04) {
    throw new Error('Invalid public key');
  }
  // eslint-disable-next-line no-bitwise
  const prefix = publicKey[64] & 1 ? 0x03 : 0x02;
  return concatBytes(new Uint8Array([prefix]), publicKey.slice(1, 33));
};

export const publicKeyToAddress = (publicKey: Uint8Array) =>
  b58.encode(concatBytes(P2PKH_PREFIX, hash160(compressPublicKey(publicKey))));

export type ZcashRecipientKind =
  | 'transparent'
  | 'shielded'
  | 'unsupportedUnified'
  | 'unsupportedType'
  | 'invalid';

// Testnet, regtest, Sapling and TEX (ZIP 320) prefixes: real Zcash addresses
// the X1 cannot pay
const UNSUPPORTED_PREFIXES = [
  'tex1',
  'textest1',
  'tm',
  't2',
  'utest1',
  'uregtest1',
  'zs1',
  'ztestsapling1',
];

/** What the send screen shows for a recipient: hint, or which error. */
export const getRecipientKind = (address: string): ZcashRecipientKind => {
  const type = getAddressType(address);
  if (type === 'unified') return 'shielded';
  if (type) return 'transparent';
  if (address.startsWith('u1')) {
    try {
      decodeUnifiedAddress(address);
      return 'unsupportedUnified';
    } catch {
      return 'invalid';
    }
  }
  return UNSUPPORTED_PREFIXES.some(prefix => address.startsWith(prefix))
    ? 'unsupportedType'
    : 'invalid';
};
