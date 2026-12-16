import { IInheritancePlan } from '@cypherock/db-interfaces';

import { ServerErrorType } from '~/constants';
import { getDB } from '~/utils';

export const isCoverAutoRenewEnabled = () =>
  Boolean(window.cysyncFeatureFlags?.COVER_AUTO_RENEW);

export const isBillingServerError = (error: any, type: ServerErrorType) =>
  Boolean(error?.isServerError) && error.code === type;

export type InheritancePlanBillingUpdate = Partial<
  Pick<IInheritancePlan, 'purchasedAt' | 'expireAt' | 'billing'>
>;

// Updates only the fields that are present, so a response without billing
// data never wipes what a previous response stored.
export const updateInheritancePlanBilling = async (
  walletId: string,
  update: InheritancePlanBillingUpdate,
) => {
  const fields: InheritancePlanBillingUpdate = {};
  if (update.purchasedAt !== undefined) fields.purchasedAt = update.purchasedAt;
  if (update.expireAt !== undefined) fields.expireAt = update.expireAt;
  if (update.billing !== undefined) fields.billing = update.billing;

  if (Object.keys(fields).length === 0) return;

  const db = getDB();
  const existingPlan = await db.inheritancePlan.getOne({ __id: walletId });
  if (!existingPlan) return;

  await db.inheritancePlan.update({ __id: walletId }, fields);
};
