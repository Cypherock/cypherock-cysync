import { blake2b } from '@noble/hashes/blake2';
import { ripemd160 } from '@noble/hashes/legacy';
import { sha256 } from '@noble/hashes/sha2';
import {
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8ToBytes,
} from '@noble/hashes/utils';

export { bytesToHex, concatBytes, hexToBytes, utf8ToBytes };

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

export const u32le = (n: number) => {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, true);
  return out;
};

export const i64le = (n: number) => {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigInt64(0, BigInt(n), true);
  return out;
};

export const compactSize = (n: number) => {
  if (n < 0xfd) return new Uint8Array([n]);
  if (n <= 0xffff) {
    const out = new Uint8Array(3);
    out[0] = 0xfd;
    new DataView(out.buffer).setUint16(1, n, true);
    return out;
  }
  return concatBytes(new Uint8Array([0xfe]), u32le(n));
};

export const withLength = (data: Uint8Array) =>
  concatBytes(compactSize(data.length), data);

export const equalBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Sequential little-endian reader that throws on truncated input. */
export class ByteReader {
  public pos = 0;

  private readonly view: DataView;

  constructor(private readonly buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }

  private need(n: number) {
    if (this.pos + n > this.buf.length) throw new Error('Truncated data');
  }

  bytes(n: number) {
    this.need(n);
    const out = this.buf.slice(this.pos, this.pos + n);
    this.pos += n;
    return out;
  }

  u8() {
    this.need(1);
    const v = this.buf[this.pos];
    this.pos += 1;
    return v;
  }

  u32() {
    this.need(4);
    const v = this.view.getUint32(this.pos, true);
    this.pos += 4;
    return v;
  }

  i64() {
    this.need(8);
    const v = Number(this.view.getBigInt64(this.pos, true));
    this.pos += 8;
    return v;
  }

  compactSize() {
    const first = this.u8();
    if (first < 0xfd) return first;
    if (first === 0xfd) {
      this.need(2);
      const v = this.view.getUint16(this.pos, true);
      this.pos += 2;
      return v;
    }
    if (first === 0xfe) return this.u32();
    throw new Error('Compact size too large');
  }

  get remaining() {
    return this.buf.length - this.pos;
  }
}
