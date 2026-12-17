import { z } from 'zod';

// Mirrors documentation/billing/contract.md of cypherock-inheritance-server.
// Amounts are integers in minor units, dates are ISO strings, and the server
// sends `null` for values that are not set.

const amountSchema = z.number().int().nonnegative();
const currencySchema = z.string().regex(/^[A-Za-z]{3}$/);
const yearsSchema = z.number().int().nonnegative().max(100);
const shortTextSchema = z.string().max(64);
const dateSchema = z.string().max(40);

export const billingCardSchema = z.object({
  brand: z.string().max(32).nullish(),
  last4: z
    .string()
    .regex(/^\d{4}$/)
    .nullish(),
});

export const billingSchema = z.object({
  status: shortTextSchema.nullish(),
  autoRenew: z.boolean().nullish(),
  nextChargeAt: dateSchema.nullish(),
  amount: amountSchema.nullish(),
  currency: currencySchema.nullish(),
  card: billingCardSchema.nullish(),
  graceEndsAt: dateSchema.nullish(),
  expiryDate: dateSchema.nullish(),
});

export const billingConfigResultSchema = z.object({
  enabled: z.boolean().nullish(),
  pricePerYear: amountSchema.nullish(),
  renewalAmount: amountSchema.nullish(),
  currency: currencySchema.nullish(),
  minYears: yearsSchema.nullish(),
  maxYears: yearsSchema.nullish(),
  graceDays: z.number().int().nonnegative().nullish(),
  extendsFrom: dateSchema.nullish(),
});

export const billingSessionResultSchema = z.object({
  sessionId: z.string().min(1).max(255),
  url: z.string().url(),
  expiresAt: dateSchema.nullish(),
  amount: amountSchema.nullish(),
  currency: currencySchema.nullish(),
  years: yearsSchema.nullish(),
});

export const billingSessionStatusSchema = z.enum([
  'pending',
  'paid',
  'failed',
  'expired',
  // Money was taken but the plan was not changed; support has to step in.
  'unapplied',
]);

export const billingSetupPurposeSchema = z.enum([
  'enableAutoRenew',
  'updateCard',
]);

export const BILLING_REASON_CARD_COUNTRY = 'cardCountryNotSupported';

export const billingSessionStatusResultSchema = z.object({
  status: billingSessionStatusSchema,
  kind: shortTextSchema.nullish(),
  expiresAt: dateSchema.nullish(),
  expiryDate: dateSchema.nullish(),
  activationDate: dateSchema.nullish(),
  payment: z
    .object({
      amount: amountSchema.nullish(),
      currency: currencySchema.nullish(),
      years: yearsSchema.nullish(),
      paidAt: dateSchema.nullish(),
      card: billingCardSchema.nullish(),
    })
    .nullish(),
  reason: shortTextSchema.nullish(),
  billing: billingSchema.nullish(),
});

export const billingAutoRenewResultSchema = z.object({
  billing: billingSchema.nullish(),
});

export const billingRedeemCouponResultSchema = z.object({
  expiryDate: dateSchema.nullish(),
  billing: billingSchema.nullish(),
});

export type InheritanceBillingResponse = z.infer<typeof billingSchema>;
export type InheritanceBillingConfigResponse = z.infer<
  typeof billingConfigResultSchema
>;
export type InheritanceBillingSessionResponse = z.infer<
  typeof billingSessionResultSchema
>;
export type InheritanceBillingSessionStatus = z.infer<
  typeof billingSessionStatusSchema
>;
export type InheritanceBillingSetupPurpose = z.infer<
  typeof billingSetupPurposeSchema
>;
export type InheritanceBillingSessionStatusResponse = z.infer<
  typeof billingSessionStatusResultSchema
>;
export type InheritanceBillingAutoRenewResponse = z.infer<
  typeof billingAutoRenewResultSchema
>;
export type InheritanceBillingRedeemCouponResponse = z.infer<
  typeof billingRedeemCouponResultSchema
>;
