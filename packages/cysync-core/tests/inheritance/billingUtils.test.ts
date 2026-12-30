import { describe, expect, test } from '@jest/globals';

import {
  addYearsToTimestamp,
  formatBillingAmount,
  formatBillingCard,
  getPlanCardBilling,
  toPlanBilling,
} from '../../src/services/inheritance/billing/utils';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-12-04T00:00:00.000Z').getTime();

describe('inheritance billing utils', () => {
  describe('toPlanBilling', () => {
    test('reads the server shape with null fields', () => {
      expect(
        toPlanBilling({
          status: 'autoRenewOff',
          autoRenew: false,
          nextChargeAt: null,
          amount: 14900,
          currency: 'usd',
          card: null,
          graceEndsAt: null,
          expiryDate: null,
        }),
      ).toEqual({
        status: 'autoRenewOff',
        autoRenew: false,
        amount: 14900,
        currency: 'usd',
      });
      expect(toPlanBilling(null)).toBeUndefined();
    });

    test('returns undefined when the server sends no billing', () => {
      expect(toPlanBilling(undefined)).toBeUndefined();
      expect(toPlanBilling({})).toBeUndefined();
    });

    test('derives the status from autoRenew when status is missing', () => {
      expect(toPlanBilling({ autoRenew: true })?.status).toEqual('active');
      expect(toPlanBilling({ autoRenew: false })?.status).toEqual(
        'autoRenewOff',
      );
    });

    test('does not guess an unknown status and drops incomplete cards', () => {
      expect(
        toPlanBilling({ status: 'somethingNew', autoRenew: true }),
      ).toBeUndefined();

      const billing = toPlanBilling({
        status: 'active',
        autoRenew: true,
        card: { brand: 'visa' },
      });

      expect(billing?.status).toEqual('active');
      expect(billing?.card).toBeUndefined();
    });

    test('maps dates, amount and card', () => {
      expect(
        toPlanBilling({
          status: 'paymentFailed',
          autoRenew: true,
          nextChargeAt: '2027-11-13T00:00:00.000Z',
          graceEndsAt: '2027-12-01T00:00:00.000Z',
          amount: 14900,
          currency: 'USD',
          card: { brand: 'visa', last4: '4242' },
        }),
      ).toEqual({
        status: 'paymentFailed',
        autoRenew: true,
        nextChargeAt: new Date('2027-11-13T00:00:00.000Z').getTime(),
        graceEndsAt: new Date('2027-12-01T00:00:00.000Z').getTime(),
        amount: 14900,
        currency: 'USD',
        card: { brand: 'visa', last4: '4242' },
      });
    });
  });

  describe('getPlanCardBilling', () => {
    const base = { purchasedAt: now - 100 * DAY, expireAt: now + 300 * DAY };

    test('keeps the legacy display for plans without billing data', () => {
      expect(getPlanCardBilling(base, now)).toBeUndefined();
      expect(
        getPlanCardBilling(
          { billing: { status: 'active', autoRenew: true } },
          now,
        ),
      ).toBeUndefined();
    });

    test('renews when auto-renew is on', () => {
      expect(
        getPlanCardBilling(
          { ...base, billing: { status: 'active', autoRenew: true } },
          now,
        ),
      ).toEqual({ state: 'renews' });
    });

    test('expires when auto-renew is off and expiry is far away', () => {
      expect(
        getPlanCardBilling(
          { ...base, billing: { status: 'autoRenewOff', autoRenew: false } },
          now,
        ),
      ).toEqual({ state: 'expires' });
    });

    test('expiring soon inside 30 days when auto-renew is off', () => {
      expect(
        getPlanCardBilling(
          {
            ...base,
            expireAt: now + 12 * DAY,
            billing: { status: 'autoRenewOff', autoRenew: false },
          },
          now,
        ),
      ).toEqual({ state: 'expiringSoon', daysLeft: 12 });
    });

    test('payment failed counts down to the end of the grace period', () => {
      expect(
        getPlanCardBilling(
          {
            ...base,
            billing: {
              status: 'paymentFailed',
              autoRenew: true,
              graceEndsAt: now + 18 * DAY,
            },
          },
          now,
        ),
      ).toEqual({ state: 'paymentFailed', daysLeft: 18 });
    });

    test('lapsed when the server says so or the plan is past expiry', () => {
      expect(
        getPlanCardBilling(
          { ...base, billing: { status: 'lapsed', autoRenew: false } },
          now,
        ),
      ).toEqual({ state: 'lapsed' });
      expect(
        getPlanCardBilling(
          {
            ...base,
            expireAt: now - DAY,
            billing: { status: 'active', autoRenew: true },
          },
          now,
        ),
      ).toEqual({ state: 'lapsed' });
    });
  });

  test('formatBillingAmount formats minor units', () => {
    expect(formatBillingAmount(14900, 'USD')).toEqual('$149');
    expect(formatBillingAmount(29800, 'USD')).toEqual('$298');
    expect(formatBillingAmount(14950, 'USD')).toEqual('$149.50');
    expect(formatBillingAmount(0, 'USD')).toEqual('$0');
  });

  test('formatBillingCard shows brand and last four digits', () => {
    expect(formatBillingCard({ brand: 'visa', last4: '4242' })).toEqual(
      'Visa •• 4242',
    );
    expect(formatBillingCard(undefined)).toBeUndefined();
  });

  test('addYearsToTimestamp keeps the calendar day', () => {
    expect(
      new Date(addYearsToTimestamp(now, 2)).toISOString().slice(0, 10),
    ).toEqual('2028-12-04');
  });
});
