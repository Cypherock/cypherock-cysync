// Little-endian byte helpers for building and parsing raw transactions.
// 64-bit values are split into two 32-bit halves so no BigInt is needed;
// they are exact for safe integers (|n| < 2^53).

const TWO_POW_32 = 2 ** 32;

const assertSafeInteger = (n: number) => {
  if (!Number.isSafeInteger(n)) throw new Error(`Not a safe integer: ${n}`);
};

export const u32le = (n: number) => {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, n, true);
  return out;
};

export const i64le = (n: number) => {
  assertSafeInteger(n);
  const high = Math.floor(n / TWO_POW_32);
  const out = new Uint8Array(8);
  const view = new DataView(out.buffer);
  view.setUint32(0, n - high * TWO_POW_32, true);
  view.setInt32(4, high, true);
  return out;
};

/** Bitcoin-style CompactSize length prefix. */
export const compactSize = (n: number) => {
  if (n < 0xfd) return new Uint8Array([n]);
  if (n <= 0xffff) {
    const out = new Uint8Array(3);
    out[0] = 0xfd;
    new DataView(out.buffer).setUint16(1, n, true);
    return out;
  }
  const out = new Uint8Array(5);
  out[0] = 0xfe;
  new DataView(out.buffer).setUint32(1, n, true);
  return out;
};

/** `data` prefixed with its CompactSize length. */
export const withLength = (data: Uint8Array) => {
  const prefix = compactSize(data.length);
  const out = new Uint8Array(prefix.length + data.length);
  out.set(prefix);
  out.set(data, prefix.length);
  return out;
};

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
    const low = this.view.getUint32(this.pos, true);
    const high = this.view.getInt32(this.pos + 4, true);
    this.pos += 8;
    return high * TWO_POW_32 + low;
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
