/* eslint-disable no-bitwise */
import { hexToUint8Array, uint8ArrayToHex } from '@cypherock/sdk-utils';
import { ed25519 } from '@noble/curves/ed25519';
import { hmac } from '@noble/hashes/hmac';
import { sha512 } from '@noble/hashes/sha512';

export interface ICardanoXpub {
  /** ed25519 public key, hex */
  publicKey: string;
  /** chain code, hex */
  chainCode: string;
}

/** CIP-1852 chains of an account */
export const CardanoChain = {
  external: 0,
  internal: 1,
  stake: 2,
} as const;

const HARDENED = 0x80000000;

const littleEndianIndex = (index: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, index, true);
  return bytes;
};

/** first 28 bytes of `z`, little endian, times 8 */
const scalarFrom = (z: Uint8Array) => {
  let scalar = BigInt(0);
  for (let i = 27; i >= 0; i -= 1) {
    scalar = (scalar << BigInt(8)) | BigInt(z[i]);
  }
  return scalar * BigInt(8);
};

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

/**
 * BIP32-Ed25519 public child derivation (CIP-3, V2), for non-hardened
 * indexes only. Every account key below the account level is non-hardened.
 *
 * Z = HMAC-SHA512(c, 0x02 | A | i), A_i = A + 8 * Z[0..28] * G,
 * c_i = HMAC-SHA512(c, 0x03 | A | i)[32..64], from the public child key
 * derivation of https://input-output-hk.github.io/adrestia/static/Ed25519_BIP.pdf
 * Checked against cardano-serialization-lib in tests/02.bip32.ts.
 */
export const deriveChildXpub = (
  parent: ICardanoXpub,
  index: number,
): ICardanoXpub => {
  if (!Number.isInteger(index) || index < 0 || index >= HARDENED) {
    throw new Error(`Cannot derive a hardened or invalid index: ${index}`);
  }

  const publicKey = hexToUint8Array(parent.publicKey);
  const chainCode = hexToUint8Array(parent.chainCode);
  const indexBytes = littleEndianIndex(index);

  const z = hmac(
    sha512,
    chainCode,
    concat(Uint8Array.of(0x02), publicKey, indexBytes),
  );
  const childChainCode = hmac(
    sha512,
    chainCode,
    concat(Uint8Array.of(0x03), publicKey, indexBytes),
  ).slice(32);

  const childPoint = ed25519.ExtendedPoint.fromHex(publicKey).add(
    ed25519.ExtendedPoint.BASE.multiply(scalarFrom(z)),
  );

  return {
    publicKey: uint8ArrayToHex(childPoint.toRawBytes()),
    chainCode: uint8ArrayToHex(childChainCode),
  };
};

/** public key of `account'/chain/index` from the account xpub, hex */
export const deriveAccountPublicKey = (
  accountXpub: ICardanoXpub,
  chain: number,
  index: number,
) => deriveChildXpub(deriveChildXpub(accountXpub, chain), index).publicKey;
