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

    const activationDate =
      result.result.subscription?.[0]?.activationDate ??
      new Date().toISOString();

    const expiryDate = result.result.subscription?.[0]?.order?.expiryDate;

    const planDetails: IInheritancePlanDetails = {
      walletId: props.walletId ?? result.result.wallet,
      name: result.result.fullName ?? '',
      nominee:
        result.result.nominee?.map(n => ({
          name: n.name ?? '',
          email: n.email ?? '',
          alternateEmail: n.alternateEmail ?? '',
        })) ?? [],
      ...(result.result.executor !== undefined
        ? {
            executor: {
              name: result.result.executor?.name ?? '',
              email: result.result.executor?.email ?? '',
              alternateEmail: result.result.executor?.alternateEmail ?? '',
            },
          }
        : {}),
      owner: {
        name: result.result.owner?.name ?? '',
        email: result.result.owner?.email ?? '',
        alternateEmail: result.result.owner?.alternateEmail ?? '',
      },
      activationDate: new Date(activationDate).getTime(),
      expiryDate: expiryDate ? new Date(expiryDate).getTime() : undefined,
      billing: toPlanBilling(result.result.billing),
      reminderPeriod:
        reminderPeriodStringToNumMap[
          result.result.emailConfig?.frequency ?? ''
        ],
    };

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
