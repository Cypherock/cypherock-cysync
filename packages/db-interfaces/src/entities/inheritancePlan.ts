import type { IEntity, IRepository } from './base';

export const InheritancePlanTypeMap = {
  gold: 'gold',
  silver: 'silver',
} as const;

export type InheritancePlanType =
  (typeof InheritancePlanTypeMap)[keyof typeof InheritancePlanTypeMap];

export const InheritanceBillingStatusMap = {
  active: 'active',
  autoRenewOff: 'autoRenewOff',
  paymentFailed: 'paymentFailed',
  lapsed: 'lapsed',
} as const;

export type InheritanceBillingStatus =
  (typeof InheritanceBillingStatusMap)[keyof typeof InheritanceBillingStatusMap];

export interface IInheritancePlanBilling {
  status: InheritanceBillingStatus;
  autoRenew: boolean;
  nextChargeAt?: number;
  graceEndsAt?: number;
  amount?: number;
  currency?: string;
  card?: {
    brand: string;
    last4: string;
  };
}

export interface IInheritancePlan extends IEntity {
  walletId: string;
  walletName: string;
  type: InheritancePlanType;
  isNominee: boolean;
  purchasedAt?: number;
  expireAt?: number;
  billing?: IInheritancePlanBilling;
}

export type IInheritancePlanRepository = IRepository<IInheritancePlan>;
