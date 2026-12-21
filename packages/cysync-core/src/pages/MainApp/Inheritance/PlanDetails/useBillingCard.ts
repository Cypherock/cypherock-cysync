import {
  IInheritancePlan,
  InheritancePlanTypeMap,
} from '@cypherock/db-interfaces';
import { useEffect, useMemo } from 'react';

import { openInheritanceBillingDialog } from '~/actions';
import { InheritanceBillingAction } from '~/dialogs/Inheritance/Billing/context';
import {
  isCoverAutoRenewEnabled,
  useBillingConfig,
  useBillingFormatters,
} from '~/dialogs/Inheritance/hooks';
import { useAuthTokenConfig } from '~/dialogs/Inheritance/hooks/useAuthConfig';
import { getInheritanceDevSessionWallet } from '~/services/inheritance/devSession';
import {
  IInheritancePlanDetails,
  resetInheritancePlanAccess,
  selectLanguage,
  useAppDispatch,
  useAppSelector,
} from '~/store';

import { buildPlanBillingView, IPlanBillingView } from './billingCardView';

export type { IPlanBillingView } from './billingCardView';

export const usePlanBillingView = (
  plan: IInheritancePlan,
  planDetails: IInheritancePlanDetails,
): IPlanBillingView => {
  const lang = useAppSelector(selectLanguage);
  const dispatch = useAppDispatch();

  const billing = planDetails.billing ?? plan.billing;
  const expireAt = planDetails.expiryDate ?? plan.expireAt;

  const { authTokenConfig } = useAuthTokenConfig({
    walletId: plan.walletId,
    authType: 'SEED',
  });
  const isOwnerGoldPlan =
    !plan.isNominee && plan.type === InheritancePlanTypeMap.gold;
  const billingConfig = useBillingConfig({
    authTokenConfig,
    isEnabled: isCoverAutoRenewEnabled() && isOwnerGoldPlan,
  });

  const format = useBillingFormatters(
    billing?.currency ?? billingConfig.currency,
  );

  // A session that is not an owner login (one from before logins recorded
  // who signed in) cannot manage billing. The plan is locked again so the
  // next Unlock signs the owner in afresh.
  useEffect(() => {
    if (
      billingConfig.isOwnerLoginRequired &&
      !getInheritanceDevSessionWallet(plan.walletId)
    ) {
      dispatch(resetInheritancePlanAccess({ walletId: plan.walletId }));
    }
  }, [billingConfig.isOwnerLoginRequired, plan.walletId]);

  return useMemo<IPlanBillingView>(() => {
    if (
      !isCoverAutoRenewEnabled() ||
      !isOwnerGoldPlan ||
      !billingConfig.isCardPaymentAvailable ||
      billingConfig.isOwnerLoginRequired ||
      !billing
    ) {
      return {};
    }

    return buildPlanBillingView({
      lang,
      billing,
      expireAt,
      renewalAmount: billingConfig.renewalAmount,
      format,
      now: Date.now(),
      open: (action: InheritanceBillingAction) => () => {
        dispatch(
          openInheritanceBillingDialog({ walletId: plan.walletId, action }),
        );
      },
    });
  }, [
    plan,
    billing,
    expireAt,
    lang,
    format,
    dispatch,
    billingConfig,
    isOwnerGoldPlan,
  ]);
};
