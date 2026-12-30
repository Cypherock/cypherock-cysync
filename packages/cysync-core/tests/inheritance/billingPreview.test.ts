import { describe, expect, test } from '@jest/globals';

import {
  addYearsToTimestamp,
  previewActiveUntil,
} from '../../src/services/inheritance/billing/utils';

const at = (iso: string) => new Date(iso).getTime();
const iso = (timestamp: number) => new Date(timestamp).toISOString();

describe('inheritance billing date preview', () => {
  describe('addYearsToTimestamp', () => {
    test('keeps the same UTC month, day and time', () => {
      expect(iso(addYearsToTimestamp(at('2027-09-15T08:30:00.000Z'), 2))).toBe(
        '2029-09-15T08:30:00.000Z',
      );
    });

    test('does not drift across a UTC day boundary', () => {
      expect(iso(addYearsToTimestamp(at('2026-12-31T23:59:59.999Z'), 1))).toBe(
        '2027-12-31T23:59:59.999Z',
      );
      expect(iso(addYearsToTimestamp(at('2027-01-01T00:00:00.000Z'), 5))).toBe(
        '2032-01-01T00:00:00.000Z',
      );
    });

    test('moves 29 February to 28 February in a non-leap year', () => {
      expect(iso(addYearsToTimestamp(at('2028-02-29T10:00:00.000Z'), 1))).toBe(
        '2029-02-28T10:00:00.000Z',
      );
    });

    test('keeps 29 February when the target year is a leap year', () => {
      expect(iso(addYearsToTimestamp(at('2028-02-29T10:00:00.000Z'), 4))).toBe(
        '2032-02-29T10:00:00.000Z',
      );
    });
  });

  describe('previewActiveUntil', () => {
    const now = at('2026-12-17T12:00:00.000Z');

    test('is exact when the server gives the base date', () => {
      expect(
        previewActiveUntil(at('2027-09-15T08:30:00.000Z'), 3, now),
      ).toEqual({
        date: at('2030-09-15T08:30:00.000Z'),
        isApproximate: false,
      });
    });

    test('extends from a base date in the past (grace period)', () => {
      expect(
        previewActiveUntil(at('2026-12-05T08:30:00.000Z'), 1, now),
      ).toEqual({
        date: at('2027-12-05T08:30:00.000Z'),
        isApproximate: false,
      });
    });

    test('is approximate and starts now without a base date', () => {
      expect(previewActiveUntil(undefined, 2, now)).toEqual({
        date: at('2028-12-17T12:00:00.000Z'),
        isApproximate: true,
      });
    });
  });
});
