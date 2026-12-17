import { bech32m } from '@scure/base';

import { ByteReader } from '@cypherock/cysync-utils';
import { concatBytes, utf8ToBytes } from '@noble/hashes/utils';

import { blake } from './hash';

// ZIP 316 unified addresses, mainnet revision 0 only ("u1...").
const HRP = 'u';
const PADDING_LENGTH = 16;
export const ORCHARD_TYPECODE = 0x03;
const ORCHARD_RECEIVER_LENGTH = 43;

// eslint-disable-next-line no-bitwise
const xor = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v ^ b[i]);

const personalization = (tag: string, ...suffix: number[]) =>
  concatBytes(utf8ToBytes(tag), new Uint8Array(suffix));

const hashH = (i: number, u: Uint8Array, length: number) =>
  blake(personalization('UA_F4Jumble_H', i, 0, 0), u, length);

const hashG = (i: number, u: Uint8Array, length: number) => {
  const blocks: Uint8Array[] = [];
  for (let j = 0; j * 64 < length; j += 1) {
    // eslint-disable-next-line no-bitwise
    const counter = [j & 0xff, j >> 8] as const;
    blocks.push(blake(personalization('UA_F4Jumble_G', i, ...counter), u, 64));
  }
  return concatBytes(...blocks).slice(0, length);
};

/** Inverse of the ZIP 316 F4Jumble permutation. */
export const f4jumbleInverse = (message: Uint8Array) => {
  const leftLength = Math.min(64, Math.floor(message.length / 2));
  const rightLength = message.length - leftLength;
  const c = message.slice(0, leftLength);
  const d = message.slice(leftLength);

  const y = xor(c, hashH(1, d, leftLength));
  const x = xor(d, hashG(1, y, rightLength));
  const a = xor(y, hashH(0, x, leftLength));
  const b = xor(x, hashG(0, a, rightLength));
  return concatBytes(a, b);
};

/** Receivers of a mainnet unified address by typecode; throws if malformed. */
export const decodeUnifiedAddress = (address: string) => {
  const { prefix, words } = bech32m.decode(
    address as `${string}1${string}`,
    false,
  );
  if (prefix !== HRP) throw new Error('Not a mainnet unified address');

  const raw = f4jumbleInverse(bech32m.fromWords(words));
  if (raw.length < PADDING_LENGTH + 2)
    throw new Error('Unified address too short');

  const padding = raw.slice(raw.length - PADDING_LENGTH);
  const expectedPadding = new Uint8Array(PADDING_LENGTH);
  expectedPadding.set(utf8ToBytes(HRP));
  if (!padding.every((v, i) => v === expectedPadding[i])) {
    throw new Error('Invalid unified address padding');
  }

  const reader = new ByteReader(raw.slice(0, raw.length - PADDING_LENGTH));
  const receivers = new Map<number, Uint8Array>();
  let lastTypecode = -1;
  while (reader.remaining > 0) {
    const typecode = reader.compactSize();
    const data = reader.bytes(reader.compactSize());
    if (typecode <= lastTypecode) {
      throw new Error('Unified address receivers out of order');
    }
    lastTypecode = typecode;
    receivers.set(typecode, data);
  }
  return receivers;
};

export const hasOrchardReceiver = (address: string) => {
  try {
    return (
      decodeUnifiedAddress(address).get(ORCHARD_TYPECODE)?.length ===
      ORCHARD_RECEIVER_LENGTH
    );
  } catch {
    return false;
  }
};
