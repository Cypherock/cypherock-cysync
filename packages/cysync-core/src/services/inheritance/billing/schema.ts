import { z } from 'zod';

// Mirrors documentation/billing/contract.md of cypherock-inheritance-server.
// Amounts are integers in minor units, dates are ISO strings, and the server
// sends `null` for values that are not set.

export const billingCardSchema = z.object({
  brand: z.string().nullish(),
  last4: z.string().nullish(),
});

export const billingSchema = z.object({
  status: z.string().nullish(),
  autoRenew: z.boolean().nullish(),
  nextChargeAt: z.string().nullish(),
  amount: z.number().nullish(),
  currency: z.string().nullish(),
  card: billingCardSchema.nullish(),
  graceEndsAt: z.string().nullish(),
  expiryDate: z.string().nullish(),
});

export const billingConfigResultSchema = z.object({
  enabled: z.boolean().nullish(),
  pricePerYear: z.number().nullish(),
  renewalAmount: z.number().nullish(),
  currency: z.string().nullish(),
  minYears: z.number().nullish(),
  maxYears: z.number().nullish(),
  graceDays: z.number().nullish(),
  extendsFrom: z.string().nullish(),
});

export const billingSessionResultSchema = z.object({
  sessionId: z.string(),
  url: z.string(),
  expiresAt: z.string().nullish(),
  amount: z.number().nullish(),
  currency: z.string().nullish(),
  years: z.number().nullish(),
});

export const billingSessionStatusSchema = z.enum([
  'pending',
  'paid',
  'failed',
  'expired',
]);

export const billingSetupPurposeSchema = z.enum([
  'enableAutoRenew',
  'updateCard',
]);

export const BILLING_REASON_CARD_COUNTRY = 'cardCountryNotSupported';

export const billingSessionStatusResultSchema = z.object({
  status: billingSessionStatusSchema,
  kind: z.string().nullish(),
  expiresAt: z.string().nullish(),
  expiryDate: z.string().nullish(),
  activationDate: z.string().nullish(),
  payment: z
    .object({
      amount: z.number().nullish(),
      currency: z.string().nullish(),
      years: z.number().nullish(),
      paidAt: z.string().nullish(),
      card: billingCardSchema.nullish(),
    })
    .nullish(),
  reason: z.string().nullish(),
  billing: billingSchema.nullish(),
});

export const billingAutoRenewResultSchema = z.object({
  billing: billingSchema.nullish(),
});

export const billingRedeemCouponResultSchema = z.object({
  expiryDate: z.string().nullish(),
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
