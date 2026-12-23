import { describe, expect, test } from '@jest/globals';

import { ByteReader, compactSize, i64le, u32le, withLength } from '../../src';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

describe('bytes', () => {
  test('i64le round-trips signed safe integers', () => {
    const values = [
      0,
      1,
      -1,
      5000,
      -10000,
      2 ** 32,
      -(2 ** 32) - 7,
      2 ** 53 - 1,
    ];
    values.forEach(v => expect(new ByteReader(i64le(v)).i64()).toBe(v));
    expect(hex(i64le(-1))).toBe('ffffffffffffffff');
    expect(hex(i64le(1))).toBe('0100000000000000');
  });

  test('i64le rejects unsafe or fractional numbers', () => {
    expect(() => i64le(2 ** 53)).toThrow();
    expect(() => i64le(1.5)).toThrow();
  });

  test('compactSize matches the Bitcoin encoding and reads back', () => {
    expect(hex(compactSize(0xfc))).toBe('fc');
    expect(hex(compactSize(0xfd))).toBe('fdfd00');
    expect(hex(compactSize(0x10000))).toBe('fe00000100');
    [0, 0xfc, 0xfd, 0xffff, 0x10000].forEach(n =>
      expect(new ByteReader(compactSize(n)).compactSize()).toBe(n),
    );
  });

  test('withLength prefixes the length', () => {
    expect(hex(withLength(new Uint8Array([1, 2])))).toBe('020102');
  });

  test('ByteReader throws on truncated input', () => {
    expect(() => new ByteReader(u32le(1).slice(0, 3)).u32()).toThrow(
      'Truncated data',
    );
  });
});
