import { IInheritancePlanBilling } from '@cypherock/db-interfaces';

import { inheritancePlanService, toPlanBilling } from '~/services';
import { AuthTokenConfig } from '~/services/utils';

export interface IServerPlanDates {
  purchasedAt?: number;
  expireAt?: number;
  billing?: IInheritancePlanBilling;
}

const toTimestamp = (date?: string) => {
  if (!date) return undefined;

  const timestamp = new Date(date).getTime();
  return Number.isNaN(timestamp) ? undefined : timestamp;
};

export const getServerPlanDates = async (
  authTokenConfig: AuthTokenConfig,
): Promise<IServerPlanDates> => {
  const result = await inheritancePlanService.getPlan({ authTokenConfig });

  if (result.error) return {};

  const subscription = result.result.subscription?.[0];

  return {
    purchasedAt: toTimestamp(
      subscription?.order?.activationDate ?? subscription?.activationDate,
    ),
    expireAt: toTimestamp(subscription?.order?.expiryDate),
    billing: toPlanBilling(result.result.billing),
  };
};
