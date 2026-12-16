import { z } from 'zod';

// Proposed contract for the Cover billing API. The server is not built yet, so
// every field the client can live without is optional.

export const billingCardSchema = z.object({
  brand: z.string().optional(),
  last4: z.string().optional(),
});

export const billingSchema = z.object({
  status: z.string().optional(),
  autoRenew: z.boolean().optional(),
  nextChargeAt: z.string().optional(),
  amount: z.number().optional(),
  currency: z.string().optional(),
  card: billingCardSchema.optional(),
  graceEndsAt: z.string().optional(),
  expiryDate: z.string().optional(),
});

export const billingConfigResultSchema = z.object({
  pricePerYear: z.number().optional(),
  currency: z.string().optional(),
  minYears: z.number().optional(),
  maxYears: z.number().optional(),
});

export const billingSessionResultSchema = z.object({
  sessionId: z.string(),
  url: z.string(),
});

export const billingSessionStatusSchema = z.enum([
  'pending',
  'paid',
  'failed',
  'expired',
]);

export const billingSessionStatusResultSchema = z.object({
  status: billingSessionStatusSchema,
  billing: billingSchema.optional(),
  activationDate: z.string().optional(),
  expiryDate: z.string().optional(),
  payment: z
    .object({
      amount: z.number().optional(),
      currency: z.string().optional(),
      card: billingCardSchema.optional(),
    })
    .optional(),
});

export const billingAutoRenewResultSchema = z.object({
  billing: billingSchema.optional(),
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
export type InheritanceBillingSessionStatusResponse = z.infer<
  typeof billingSessionStatusResultSchema
>;
export type InheritanceBillingAutoRenewResponse = z.infer<
  typeof billingAutoRenewResultSchema
>;
