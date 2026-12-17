import {
  IInheritancePlan,
  IInheritancePlanBilling,
  InheritanceBillingStatus,
  InheritanceBillingStatusMap,
} from '@cypherock/db-interfaces';

import type { InheritanceBillingResponse } from './schema';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const EXPIRING_SOON_DAYS = 30;

export const parseServerDate = (date?: string | null) => {
  if (!date) return undefined;

  const timestamp = new Date(date).getTime();
  return Number.isNaN(timestamp) ? undefined : timestamp;
};

const isBillingStatus = (
  status?: string | null,
): status is InheritanceBillingStatus =>
  Boolean(status) &&
  (Object.values(InheritanceBillingStatusMap) as string[]).includes(
    status as string,
  );

export const toPlanBilling = (
  billing?: InheritanceBillingResponse | null,
): IInheritancePlanBilling | undefined => {
  if (!billing) return undefined;
  if (typeof billing.autoRenew !== 'boolean' && !billing.status) {
    return undefined;
  }

  // A status this client does not know is not guessed from other fields.
  if (billing.status && !isBillingStatus(billing.status)) return undefined;

  const autoRenew = billing.autoRenew ?? false;
  let status: InheritanceBillingStatus = autoRenew
    ? InheritanceBillingStatusMap.active
    : InheritanceBillingStatusMap.autoRenewOff;

  if (isBillingStatus(billing.status)) {
    status = billing.status;
  }

  const result: IInheritancePlanBilling = { status, autoRenew };

  const nextChargeAt = parseServerDate(billing.nextChargeAt);
  if (nextChargeAt !== undefined) result.nextChargeAt = nextChargeAt;

  const graceEndsAt = parseServerDate(billing.graceEndsAt);
  if (graceEndsAt !== undefined) result.graceEndsAt = graceEndsAt;

  if (typeof billing.amount === 'number') result.amount = billing.amount;
  if (billing.currency) result.currency = billing.currency;

  if (billing.card?.brand && billing.card.last4) {
    result.card = { brand: billing.card.brand, last4: billing.card.last4 };
  }

  return result;
};

// The local database keeps what the dashboard needs (status and dates). The
// card is only shown on the plan page, which reads it from the server.
export const toStoredPlanBilling = (
  billing: IInheritancePlanBilling,
): IInheritancePlanBilling => {
  const stored = { ...billing };
  delete stored.card;
  return stored;
};

// The server accepts three groups of digits joined by dashes. Spaces around
// the code, other separators and a code typed without dashes are tidied up.
export const normalizeActivationCode = (code: string) => {
  const trimmed = code.trim();
  const digits = trimmed.replace(/[\s\-–—_.]/g, '');

  if (/^\d{12}$/.test(digits)) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}`;
  }

  return trimmed;
};

export const formatBillingAmount = (
  amountInMinorUnits: number,
  currency: string,
) => {
  const amount = amountInMinorUnits / 100;

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  } catch (error) {
    return `${amount} ${currency}`;
  }
};

export const formatBillingCard = (card?: { brand: string; last4: string }) => {
  if (!card) return undefined;

  const brand = card.brand.charAt(0).toUpperCase() + card.brand.slice(1);
  return `${brand} •• ${card.last4}`;
};

// The server's expiry rule: the same UTC month, day and time N years later,
// with 29 February landing on 28 February in a non-leap year.
export const addYearsToTimestamp = (timestamp: number, years: number) => {
  const base = new Date(timestamp);
  const result = new Date(base);
  result.setUTCFullYear(base.getUTCFullYear() + years);
  if (result.getUTCMonth() !== base.getUTCMonth()) result.setUTCDate(0);
  return result.getTime();
};

export interface IActiveUntilPreview {
  date: number;
  isApproximate: boolean;
}

// `extendsFrom` comes from the billing config. Without it the period starts
// when the payment is applied, so the preview can only be approximate.
export const previewActiveUntil = (
  extendsFrom: number | undefined,
  years: number,
  now: number,
): IActiveUntilPreview => ({
  date: addYearsToTimestamp(extendsFrom ?? now, years),
  isApproximate: extendsFrom === undefined,
});

export const getDaysLeft = (until: number, now: number) =>
  Math.max(0, Math.ceil((until - now) / DAY_IN_MS));

export const InheritancePlanCardStateMap = {
  renews: 'renews',
  expires: 'expires',
  expiringSoon: 'expiringSoon',
  paymentFailed: 'paymentFailed',
  lapsed: 'lapsed',
} as const;

export type InheritancePlanCardState =
  (typeof InheritancePlanCardStateMap)[keyof typeof InheritancePlanCardStateMap];

export interface IInheritancePlanCardBilling {
  state: InheritancePlanCardState;
  daysLeft?: number;
}

// Only plans that carry billing data get a billing state; everything else
// keeps the legacy expiry display.
export const getPlanCardBilling = (
  plan: Pick<IInheritancePlan, 'billing' | 'expireAt' | 'purchasedAt'>,
  now: number,
): IInheritancePlanCardBilling | undefined => {
  const { billing, expireAt } = plan;
  if (!billing || !plan.purchasedAt || !expireAt) return undefined;

  if (billing.status === InheritanceBillingStatusMap.paymentFailed) {
    return {
      state: InheritancePlanCardStateMap.paymentFailed,
      daysLeft: getDaysLeft(billing.graceEndsAt ?? expireAt, now),
    };
  }

  if (billing.status === InheritanceBillingStatusMap.lapsed || expireAt < now) {
    return { state: InheritancePlanCardStateMap.lapsed };
  }

  if (billing.autoRenew) {
    return { state: InheritancePlanCardStateMap.renews };
  }

  const daysLeft = getDaysLeft(expireAt, now);
  if (daysLeft <= EXPIRING_SOON_DAYS) {
    return { state: InheritancePlanCardStateMap.expiringSoon, daysLeft };
  }

  return { state: InheritancePlanCardStateMap.expires };
};
