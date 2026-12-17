import { IInheritancePlan } from '@cypherock/db-interfaces';

import { ServerErrorType } from '~/constants';
import {
  inheritancePlanService,
  isInheritanceBillingMocked,
  parseServerDate,
  toPlanBilling,
  toStoredPlanBilling,
} from '~/services';
import { AuthTokenConfig } from '~/services/utils';
import { getDB } from '~/utils';

export const isCoverAutoRenewEnabled = () =>
  Boolean(window.cysyncFeatureFlags?.COVER_AUTO_RENEW);

export const isBillingServerError = (error: any, type: ServerErrorType) =>
  Boolean(error?.isServerError) && error.code === type;

export type InheritancePlanBillingUpdate = Partial<
  Pick<IInheritancePlan, 'purchasedAt' | 'expireAt' | 'billing'>
>;

// Reads the plan's billing state from the server. Used when a response did
// not carry it, so nothing about a payment is assumed locally.
export const fetchPlanBilling = async (
  authTokenConfig?: AuthTokenConfig,
): Promise<Pick<InheritancePlanBillingUpdate, 'expireAt' | 'billing'>> => {
  if (!authTokenConfig || isInheritanceBillingMocked()) return {};

  try {
    const response = await inheritancePlanService.getPlan({ authTokenConfig });
    if (!response.result) return {};

    return {
      billing: toPlanBilling(response.result.billing),
      expireAt: parseServerDate(
        response.result.subscription?.[0]?.order?.expiryDate,
      ),
    };
  } catch (error) {
    return {};
  }
};

// Updates only the fields that are present, so a response without billing
// data never wipes what a previous response stored.
export const updateInheritancePlanBilling = async (
  walletId: string,
  update: InheritancePlanBillingUpdate,
) => {
  const fields: InheritancePlanBillingUpdate = {};
  if (update.purchasedAt !== undefined) fields.purchasedAt = update.purchasedAt;
  if (update.expireAt !== undefined) fields.expireAt = update.expireAt;
  if (update.billing !== undefined) {
    fields.billing = toStoredPlanBilling(update.billing);
  }

  if (Object.keys(fields).length === 0) return;

  const db = getDB();
  const existingPlan = await db.inheritancePlan.getOne({ __id: walletId });
  if (!existingPlan) return;

  await db.inheritancePlan.update({ __id: walletId }, fields);
};
