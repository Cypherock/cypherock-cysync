/* eslint-disable no-bitwise */

/**
 * Minimal CBOR encoder covering exactly what a Cardano transaction needs.
 * Kept in-house so the package stays dependency-light and works in both the
 * browser (desktop) and node (cli).
 */

export type CborValue =
  | { kind: 'uint'; value: bigint }
  | { kind: 'bytes'; value: Uint8Array }
  | { kind: 'array'; value: CborValue[] }
  | { kind: 'map'; value: [CborValue, CborValue][] }
  | { kind: 'tag'; tag: number; value: CborValue }
  | { kind: 'simple'; value: 'true' | 'false' | 'null' }
  | { kind: 'raw'; value: Uint8Array };

export const cbor = {
  uint: (value: bigint | number | string): CborValue => ({
    kind: 'uint',
    value: BigInt(value),
  }),
  bytes: (value: Uint8Array): CborValue => ({ kind: 'bytes', value }),
  array: (value: CborValue[]): CborValue => ({ kind: 'array', value }),
  map: (value: [CborValue, CborValue][]): CborValue => ({
    kind: 'map',
    value,
  }),
  tag: (tag: number, value: CborValue): CborValue => ({
    kind: 'tag',
    tag,
    value,
  }),
  true: (): CborValue => ({ kind: 'simple', value: 'true' }),
  null: (): CborValue => ({ kind: 'simple', value: 'null' }),
  /** already-encoded CBOR, embedded verbatim */
  raw: (value: Uint8Array): CborValue => ({ kind: 'raw', value }),
};

const encodeHead = (major: number, value: bigint): number[] => {
  const m = major << 5;
  if (value < BigInt(24)) return [m | Number(value)];
  if (value < BigInt(0x100)) return [m | 24, Number(value)];
  if (value < BigInt(0x10000)) {
    const v = Number(value);
    return [m | 25, (v >> 8) & 0xff, v & 0xff];
  }
  if (value < BigInt(0x100000000)) {
    const v = Number(value);
    return [
      m | 26,
      (v >>> 24) & 0xff,
      (v >>> 16) & 0xff,
      (v >>> 8) & 0xff,
      v & 0xff,
    ];
  }
  const out = [m | 27];
  for (let i = 7; i >= 0; i -= 1) {
    out.push(Number((value >> BigInt(i * 8)) & BigInt(0xff)));
  }
  return out;
};

const encodeInto = (item: CborValue, out: number[]) => {
  switch (item.kind) {
    case 'uint':
      out.push(...encodeHead(0, item.value));
      break;
    case 'bytes':
      out.push(...encodeHead(2, BigInt(item.value.length)));
      out.push(...Array.from(item.value));
      break;
    case 'array':
      out.push(...encodeHead(4, BigInt(item.value.length)));
      item.value.forEach(e => encodeInto(e, out));
      break;
    case 'map':
      out.push(...encodeHead(5, BigInt(item.value.length)));
      item.value.forEach(([k, v]) => {
        encodeInto(k, out);
        encodeInto(v, out);
      });
      break;
    case 'tag':
      out.push(...encodeHead(6, BigInt(item.tag)));
      encodeInto(item.value, out);
      break;
    case 'simple':
      out.push({ false: 0xf4, true: 0xf5, null: 0xf6 }[item.value]);
      break;
    case 'raw':
      out.push(...Array.from(item.value));
      break;
    default:
      throw new Error('Unsupported CBOR value');
  }
};

export const encodeCbor = (item: CborValue): Uint8Array => {
  const out: number[] = [];
  encodeInto(item, out);
  return Uint8Array.from(out);
};
