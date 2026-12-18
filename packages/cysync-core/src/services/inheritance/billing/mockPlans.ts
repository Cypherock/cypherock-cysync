import {
  IInheritancePlan,
  IInheritancePlanBilling,
} from '@cypherock/db-interfaces';

import { getInheritanceBillingMockScenario } from './mock';

// Development-only plans shown when COVER_BILLING_MOCK is on, so every billing
// state can be seen without a device. They live in memory only and are never
// written to the database.

const MOCK_PLAN_PREFIX = 'cover-mock-';
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const PRICE_PER_YEAR = 14900;

export const MOCK_AUTH_TOKENS = {
  accessToken: 'cover-mock-access-token',
  refreshToken: 'cover-mock-refresh-token',
};

export const MOCK_CHECKOUT_WALLET_ID = `${MOCK_PLAN_PREFIX}checkout`;

export const isMockInheritancePlan = (walletId?: string) =>
  Boolean(walletId?.startsWith(MOCK_PLAN_PREFIX));

const visa = { brand: 'visa', last4: '4242' };
const mastercard = { brand: 'mastercard', last4: '4444' };

const createPlan = (
  key: string,
  walletName: string,
  now: number,
  params: {
    type?: IInheritancePlan['type'];
    isNominee?: boolean;
    purchasedDaysAgo?: number;
    expiresInDays?: number;
    billing?: IInheritancePlanBilling;
  },
): IInheritancePlan => ({
  __id: `${MOCK_PLAN_PREFIX}${key}`,
  walletId: `${MOCK_PLAN_PREFIX}${key}`,
  walletName,
  type: params.type ?? 'gold',
  isNominee: params.isNominee ?? false,
  purchasedAt:
    params.purchasedDaysAgo !== undefined
      ? now - params.purchasedDaysAgo * DAY_IN_MS
      : undefined,
  expireAt:
    params.expiresInDays !== undefined
      ? now + params.expiresInDays * DAY_IN_MS
      : undefined,
  billing: params.billing,
});

export const getMockInheritancePlans = (now: number): IInheritancePlan[] => {
  const variant = getInheritanceBillingMockScenario().plans ?? 'all';
  if (variant === 'none') return [];

  const amount = { amount: PRICE_PER_YEAR, currency: 'usd' };

  const plans = [
    createPlan('renews', 'Mock Renews', now, {
      purchasedDaysAgo: 200,
      expiresInDays: 165,
      billing: {
        status: 'active',
        autoRenew: true,
        nextChargeAt: now + 165 * DAY_IN_MS,
        card: visa,
        ...amount,
      },
    }),
    createPlan('expires', 'Mock Expires', now, {
      purchasedDaysAgo: 65,
      expiresInDays: 300,
      billing: {
        status: 'autoRenewOff',
        autoRenew: false,
        card: mastercard,
        ...amount,
      },
    }),
    createPlan('expiring-soon', 'Mock Ending Soon', now, {
      purchasedDaysAgo: 353,
      expiresInDays: 12,
      billing: { status: 'autoRenewOff', autoRenew: false, ...amount },
    }),
    createPlan('failed', 'Mock Failed', now, {
      purchasedDaysAgo: 377,
      expiresInDays: -12,
      billing: {
        status: 'paymentFailed',
        autoRenew: true,
        nextChargeAt: now + 2 * DAY_IN_MS,
        graceEndsAt: now + 9 * DAY_IN_MS,
        card: visa,
        ...amount,
      },
    }),
    createPlan('lapsed', 'Mock Expired', now, {
      purchasedDaysAgo: 405,
      expiresInDays: -40,
      billing: { status: 'lapsed', autoRenew: false, card: visa, ...amount },
    }),
    createPlan('pending', 'Mock Pending', now, {}),
    createPlan('silver', 'Mock Silver', now, {
      type: 'silver',
      purchasedDaysAgo: 330,
      expiresInDays: 400,
    }),
    createPlan('nominee', 'Mock Nominee Gold', now, {
      isNominee: true,
      purchasedDaysAgo: 100,
      expiresInDays: 265,
    }),
  ];

  return variant === 'withoutSilver'
    ? plans.filter(plan => plan.type !== 'silver')
    : plans;
};

const person = (name: string, slug: string) => ({
  name,
  email: `${slug}@example.com`,
  alternateEmail: `${slug}.alt@example.com`,
});

export const getMockInheritancePlanDetails = (plan: IInheritancePlan) => ({
  walletId: plan.walletId,
  name: plan.walletName,
  activationDate: plan.purchasedAt ?? Date.now(),
  expiryDate: plan.expireAt,
  billing: plan.billing,
  owner: person('Alex Owner', 'alex.owner'),
  nominee:
    plan.type === 'gold'
      ? [person('Sam Nominee', 'sam.nominee'), person('Kim Nominee', 'kim')]
      : [],
  ...(plan.type === 'gold'
    ? { executor: person('Jo Executor', 'jo.executor') }
    : {}),
  reminderPeriod: 3,
});
