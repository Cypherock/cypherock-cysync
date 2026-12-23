import { blake2b } from '@noble/hashes/blake2';
import { ripemd160 } from '@noble/hashes/legacy';
import { sha256 } from '@noble/hashes/sha2';
import { utf8ToBytes } from '@noble/hashes/utils';

/** BLAKE2b with a 16-byte personalization, the hash ZIP 244 and ZIP 316 use. */
export const blake = (
  personalization: Uint8Array | string,
  data: Uint8Array = new Uint8Array(0),
  dkLen = 32,
) =>
  blake2b(data, {
    dkLen,
    personalization:
      typeof personalization === 'string'
        ? utf8ToBytes(personalization)
        : personalization,
  });

export const sha256d = (data: Uint8Array) => sha256(sha256(data));

export const hash160 = (data: Uint8Array) => ripemd160(sha256(data));
