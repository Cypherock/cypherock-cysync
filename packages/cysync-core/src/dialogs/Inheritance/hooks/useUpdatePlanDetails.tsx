import { assert } from '@cypherock/cysync-utils';
import { useCallback } from 'react';

import { inheritancePlanService, toPlanBilling } from '~/services';
import { AuthTokenConfig } from '~/services/utils';
import {
  IInheritancePlanDetails,
  reminderPeriodStringToNumMap,
  updateInheritancePlanDetails,
  useAppDispatch,
} from '~/store';

import {
  isCoverAutoRenewEnabled,
  updateInheritancePlanBilling,
} from './planBilling';

type ServerPlan = NonNullable<
  Awaited<ReturnType<typeof inheritancePlanService.getPlan>>['result']
>;

interface IServerPerson {
  name?: string | null;
  email?: string | null;
  alternateEmail?: string | null;
}

const toPerson = (person?: IServerPerson | null) => ({
  name: person?.name ?? '',
  email: person?.email ?? '',
  alternateEmail: person?.alternateEmail ?? '',
});

const toPlanDetails = (
  serverPlan: ServerPlan,
  walletId?: string,
): IInheritancePlanDetails => {
  const subscription = serverPlan.subscription?.[0];
  const activationDate =
    subscription?.activationDate ?? new Date().toISOString();
  const expiryDate = subscription?.order?.expiryDate;

  return {
    walletId: walletId ?? serverPlan.wallet,
    name: serverPlan.fullName ?? '',
    nominee: serverPlan.nominee?.map(toPerson) ?? [],
    ...(serverPlan.executor !== undefined
      ? { executor: toPerson(serverPlan.executor) }
      : {}),
    owner: toPerson(serverPlan.owner),
    activationDate: new Date(activationDate).getTime(),
    expiryDate: expiryDate ? new Date(expiryDate).getTime() : undefined,
    billing: toPlanBilling(serverPlan.billing),
    reminderPeriod:
      reminderPeriodStringToNumMap[serverPlan.emailConfig?.frequency ?? ''],
  };
};

export const useUpdatePlanDetails = (props: {
  authTokenConfig?: AuthTokenConfig;
  // The wallet the request is authenticated as, when the caller knows it.
  walletId?: string;
}) => {
  const dispatch = useAppDispatch();

  const fetchAndUpdatePlan = useCallback(async () => {
    assert(props.authTokenConfig, 'No authTokenConfig provided');
    const result = await inheritancePlanService.getPlan({
      authTokenConfig: props.authTokenConfig,
    });

    if (result.error) {
      throw result.error;
    }

    // Local data is written for the wallet that was asked about, never for
    // whichever wallet the response names.
    assert(
      !props.walletId || result.result.wallet === props.walletId,
      'Plan details belong to a different wallet',
    );

    const planDetails = toPlanDetails(result.result, props.walletId);

    if (isCoverAutoRenewEnabled()) {
      await updateInheritancePlanBilling(planDetails.walletId, {
        expireAt: planDetails.expiryDate,
        billing: planDetails.billing,
      });
    }

    dispatch(
      updateInheritancePlanDetails({
        walletId: planDetails.walletId,
        planDetails,
      }),
    );
  }, [props, dispatch]);

  return { fetchAndUpdatePlan };
};
