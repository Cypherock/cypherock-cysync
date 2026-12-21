import {
  AlertBox,
  Button,
  DashboardWallet,
  Divider,
  Flex,
  parseLangTemplate,
  Typography,
} from '@cypherock/cysync-ui';
import { IInheritancePlan } from '@cypherock/db-interfaces';
import React, { FC, useCallback, useMemo } from 'react';
import { useDispatch } from 'react-redux';

import {
  openInheritanceEstateRecoveryDialog,
  openInheritanceSyncPlansDialog,
} from '~/actions';
import { routes } from '~/constants';
import { isCoverAutoRenewEnabled } from '~/dialogs/Inheritance/hooks/planBilling';
import { useNavigateTo } from '~/hooks';
import { getPlanCardBilling, InheritancePlanCardStateMap } from '~/services';
import {
  selectInheritancePlans,
  selectLanguage,
  useAppSelector,
} from '~/store';

import { InheritancePageLayout } from '../Layout';

export const InheritancePlanList: FC = () => {
  const lang = useAppSelector(selectLanguage);
  const dispatch = useDispatch();
  const inheritancePlans = useAppSelector(selectInheritancePlans);
  const navigateTo = useNavigateTo();

  const openSyncPlans = useCallback(() => {
    dispatch(openInheritanceSyncPlansDialog());
  }, [dispatch]);

  const toSetup = useCallback(() => {
    navigateTo(routes.inheritance.choosePlan.path);
  }, [navigateTo]);

  const ownerPlans = useMemo(
    () => inheritancePlans.filter(p => !p.isNominee),
    [inheritancePlans],
  );
  const nomineePlans = useMemo(
    () => inheritancePlans.filter(p => p.isNominee),
    [inheritancePlans],
  );

  const hasNomineePlans = nomineePlans.length > 0;

  const isAutoRenewEnabled = useMemo(() => isCoverAutoRenewEnabled(), []);

  const getCardBilling = (plan: IInheritancePlan) =>
    isAutoRenewEnabled && !plan.isNominee
      ? getPlanCardBilling(plan, Date.now())
      : undefined;

  const billingAlerts = ownerPlans
    .map(plan => ({ plan, cardBilling: getCardBilling(plan) }))
    .filter(
      ({ cardBilling }) =>
        cardBilling?.state === InheritancePlanCardStateMap.paymentFailed ||
        cardBilling?.state === InheritancePlanCardStateMap.lapsed,
    );

  const toPlanDetails = (plan: IInheritancePlan) => {
    navigateTo(
      `${routes.inheritance.planDetails.path}?walletId=${plan.walletId}`,
    );
  };

  const toEstateRecovery = (plan: IInheritancePlan) => {
    dispatch(openInheritanceEstateRecoveryDialog({ walletId: plan.walletId }));
  };

  const getPlanCardComponent = (plan: IInheritancePlan) => {
    const currentDate = Date.now();

    const isExpiring = Boolean(
      plan.purchasedAt &&
        plan.expireAt &&
        plan.expireAt < currentDate + 1 * 30 * 24 * 60 * 60 * 1000,
    );

    const isExpired = Boolean(
      plan.purchasedAt && plan.expireAt && plan.expireAt < currentDate,
    );

    const isPaymentPending = !(plan.purchasedAt && plan.expireAt);
    const cardBilling = getCardBilling(plan);

    return (
      <DashboardWallet
        key={plan.__id}
        isNone={false}
        type={plan.type}
        isExpiring={isExpiring}
        isExpired={isExpired}
        isPaymentPending={isPaymentPending}
        name={plan.walletName}
        lang={lang.strings}
        startDate={plan.purchasedAt ?? plan.meta?.created ?? currentDate}
        expiryDate={plan.expireAt ?? currentDate}
        billingState={cardBilling?.state}
        billingDaysLeft={cardBilling?.daysLeft}
        onClick={() =>
          plan.isNominee ? toEstateRecovery(plan) : toPlanDetails(plan)
        }
      />
    );
  };

  return (
    <InheritancePageLayout
      onActionButtonClick={openSyncPlans}
      actionButtonText={lang.strings.inheritance.buttons.syncFromEmail}
    >
      <Flex direction="column" $flex={1} gap={32}>
        {billingAlerts.map(({ plan, cardBilling }) => {
          const strings = lang.strings.inheritanceBilling.banner;
          const isFailed =
            cardBilling?.state === InheritancePlanCardStateMap.paymentFailed;

          return (
            <Flex key={plan.walletId} align="center" gap={16} width="100%">
              <AlertBox
                variant="warning"
                alert={parseLangTemplate(
                  isFailed ? strings.failedTitle : strings.lapsedTitle,
                  { walletName: plan.walletName },
                )}
                subAlert={
                  isFailed
                    ? parseLangTemplate(strings.failedSubtext, {
                        days: cardBilling.daysLeft ?? 0,
                      })
                    : strings.lapsedSubtext
                }
              />
              <Button
                variant="secondary"
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                onClick={() => toPlanDetails(plan)}
              >
                {isFailed ? strings.updateCard : strings.viewPlan}
              </Button>
            </Flex>
          );
        })}
        <Flex direction="column" gap={24}>
          <Flex direction="column" gap={8}>
            <Typography variant="h6">
              {lang.strings.inheritance.homePage.headers.owner.title}
            </Typography>
            <Typography variant="p" color="muted" $fontSize={14}>
              {lang.strings.inheritance.homePage.headers.owner.subtitle}
            </Typography>
          </Flex>
          <Flex gap={16} $flex={1} width="100%" $flexWrap="wrap">
            <DashboardWallet
              isNone
              type="silver"
              isExpiring={false}
              isExpired={false}
              isPaymentPending={false}
              name=""
              lang={lang.strings}
              startDate={0}
              expiryDate={0}
              onClick={toSetup}
            />
            {ownerPlans.map(getPlanCardComponent)}
          </Flex>
        </Flex>
        {hasNomineePlans && (
          <>
            <Divider variant="horizontal" />
            <Flex direction="column" gap={24}>
              <Flex direction="column" gap={8}>
                <Typography variant="h6">
                  {lang.strings.inheritance.homePage.headers.nominee.title}
                </Typography>
                <Typography variant="p" color="muted" $fontSize={14}>
                  {lang.strings.inheritance.homePage.headers.nominee.subtitle}
                </Typography>
              </Flex>
              <Flex gap={16} $flex={1} width="100%" $flexWrap="wrap">
                {nomineePlans.map(getPlanCardComponent)}
              </Flex>
            </Flex>
          </>
        )}
      </Flex>
    </InheritancePageLayout>
  );
};
