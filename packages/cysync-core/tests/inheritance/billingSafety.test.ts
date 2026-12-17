import { describe, expect, test } from '@jest/globals';

import {
  billingSchema,
  billingSessionResultSchema,
  billingSessionStatusResultSchema,
} from '../../src/services/inheritance/billing/schema';
import { isAllowedBillingUrl } from '../../src/services/inheritance/billing/url';
import {
  normalizeActivationCode,
  toPlanBilling,
  toStoredPlanBilling,
} from '../../src/services/inheritance/billing/utils';

describe('inheritance billing safety', () => {
  describe('isAllowedBillingUrl', () => {
    test('allows only the hosted checkout over https', () => {
      expect(
        isAllowedBillingUrl('https://checkout.stripe.com/c/pay/cs_test_1#abc'),
      ).toBe(true);
    });

    test('refuses other hosts, schemes and malformed addresses', () => {
      const refused = [
        'http://checkout.stripe.com/c/pay/cs_1',
        'https://checkout.stripe.com.evil.example/c/pay',
        'https://evil.example/checkout.stripe.com',
        'https://user:pass@checkout.stripe.com/c/pay',
        'https://www.cypherock.com/product/cypherock-cover/',
        'file:///Applications/Calculator.app',
        'smb://host/share',
        'data:text/html,hello',
        'checkout.stripe.com',
        '',
        undefined,
        null,
      ];

      for (const url of refused) {
        expect(isAllowedBillingUrl(url)).toBe(false);
      }
    });

    test('allows the mock page only when the mock is on', () => {
      const mockUrl = 'https://www.cypherock.com/product/cypherock-cover/';

      expect(isAllowedBillingUrl(mockUrl, { isMocked: true })).toBe(true);
      expect(isAllowedBillingUrl(mockUrl, { isMocked: false })).toBe(false);
    });
  });

  describe('schemas', () => {
    const session = {
      sessionId: 'cs_test_1',
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
      expiresAt: '2026-12-17T18:05:35.000Z',
      amount: 29800,
      currency: 'usd',
      years: 2,
    };

    test('accept the server shapes', () => {
      expect(billingSessionResultSchema.parse(session)).toEqual(session);
      expect(
        billingSessionStatusResultSchema.safeParse({
          sessionId: 'cs_test_1',
          kind: 'setup',
          status: 'paid',
          expiresAt: null,
          expiryDate: '2027-12-17T17:45:58.769Z',
          activationDate: null,
          payment: {
            amount: 0,
            currency: 'usd',
            years: 0,
            paidAt: '2026-12-17T17:46:27.089Z',
            card: { brand: 'visa', last4: '4242', expMonth: 12, expYear: 2034 },
          },
          reason: null,
          billing: null,
        }).success,
      ).toBe(true);
    });

    test('refuse values outside what the contract allows', () => {
      const badSessions = [
        { ...session, url: 'not a url' },
        { ...session, amount: -1 },
        { ...session, amount: 149.5 },
        { ...session, currency: 'dollars' },
        { ...session, years: 1.5 },
        { ...session, sessionId: '' },
      ];

      for (const value of badSessions) {
        expect(billingSessionResultSchema.safeParse(value).success).toBe(false);
      }

      expect(
        billingSchema.safeParse({ card: { brand: 'visa', last4: '42424' } })
          .success,
      ).toBe(false);
      expect(
        billingSchema.safeParse({ card: { brand: 'visa', last4: '<b>1' } })
          .success,
      ).toBe(false);
    });
  });

  describe('normalizeActivationCode', () => {
    test('produces the three dash-separated groups the server accepts', () => {
      expect(normalizeActivationCode(' 1234-5678-9012 ')).toEqual(
        '1234-5678-9012',
      );
      expect(normalizeActivationCode('123456789012')).toEqual('1234-5678-9012');
      expect(normalizeActivationCode('1234 5678 9012')).toEqual(
        '1234-5678-9012',
      );
    });

    test('leaves anything else for the server to refuse', () => {
      expect(normalizeActivationCode('ABCD-1234')).toEqual('ABCD-1234');
      expect(normalizeActivationCode('12345')).toEqual('12345');
    });
  });

  test('the session status schema accepts the unapplied state', () => {
    expect(
      billingSessionStatusResultSchema.safeParse({
        status: 'unapplied',
        reason: 'paidNotApplied',
        payment: null,
        expiryDate: null,
      }).success,
    ).toBe(true);
  });

  describe('billing state', () => {
    test('a status this client does not know is not turned into active', () => {
      expect(
        toPlanBilling({ status: 'suspended', autoRenew: true }),
      ).toBeUndefined();
    });

    test('the card is not kept in the stored copy', () => {
      const billing = toPlanBilling({
        status: 'active',
        autoRenew: true,
        card: { brand: 'visa', last4: '4242' },
      });

      expect(billing?.card).toEqual({ brand: 'visa', last4: '4242' });
      expect(billing && toStoredPlanBilling(billing)).toEqual({
        status: 'active',
        autoRenew: true,
      });
      expect(billing?.card).toBeDefined();
    });
  });
});
