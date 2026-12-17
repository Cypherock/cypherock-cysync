import {
  Typography,
  Container,
  Flex,
  PlanCard,
  Button,
  ArrowBackGoldenIcon,
} from '@cypherock/cysync-ui';
import React, { FC, useCallback, useMemo } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';

import {
  openInheritanceGoldPlanPurchaseDialog,
  openInheritanceSilverPlanPurchaseDialog,
} from '~/actions';
import { isCoverAutoRenewEnabled } from '~/dialogs/Inheritance/hooks/planBilling';
import { isInheritanceBillingMocked } from '~/services';
import {
  getInheritanceDevSessionWallets,
  isInheritanceDevSessionOwner,
} from '~/services/inheritance/devSession';
import { analyticsService, ANALYTICS_EVENTS } from '~/services/analytics';
import {
  selectInheritancePlans,
  selectLanguage,
  useAppSelector,
} from '~/store';

import { InheritancePageLayout } from './Layout';

export const InheritanceChoosePlan: FC = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritance.choosePlan;
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const plans = useAppSelector(selectInheritancePlans);

  // Silver is no longer sold to new users; owners of a Silver plan keep it.
  const showSilverPlan = useMemo(
    () =>
      !isCoverAutoRenewEnabled() ||
      plans.some(plan => plan.type === 'silver' && !plan.isNominee),
    [plans],
  );

  const SilverPlanFeatures = strings.plans.features.map((cur, i) => ({
    text: cur,
    available: i < 3,
  }));

  const GoldPlanFeatures = strings.plans.features.map(cur => ({
    text: cur,
    available: true,
  }));

  const onBack = useCallback(() => {
    navigate(-1);
  }, [navigate]);

  const openSilverPlanSetup = useCallback(() => {
    analyticsService.trackEvent(
      ANALYTICS_EVENTS.INHERITANCE_SILVER_PLAN_CLICKED,
    );
    dispatch(openInheritanceSilverPlanPurchaseDialog());
  }, [dispatch]);

  const openGoldPlanSetup = useCallback(() => {
    analyticsService.trackEvent(ANALYTICS_EVENTS.INHERITANCE_GOLD_PLAN_CLICKED);
    dispatch(openInheritanceGoldPlanPurchaseDialog());
  }, [dispatch]);

  const openMockGoldCheckout = useCallback(() => {
    dispatch(openInheritanceGoldPlanPurchaseDialog({ isMockCheckout: true }));
  }, [dispatch]);

  const devSessionWallets = useMemo(
    () =>
      isCoverAutoRenewEnabled()
        ? getInheritanceDevSessionWallets().filter(
            wallet =>
              isInheritanceDevSessionOwner(wallet) &&
              wallet.planType?.toLowerCase() !== 'silver',
          )
        : [],
    [],
  );

  return (
    <InheritancePageLayout
      {...(isInheritanceBillingMocked() && isCoverAutoRenewEnabled()
        ? {
            actionButtonText: 'Dev: mock Gold checkout',
            onActionButtonClick: openMockGoldCheckout,
          }
        : {})}
    >
      <Container direction="column" gap={24} $flex={1}>
        {devSessionWallets.length > 0 && (
          <Flex gap={8} $flexWrap="wrap">
            {devSessionWallets.map(wallet => (
              <Button
                key={wallet.walletId}
                variant="secondary"
                size="sm"
                onClick={() =>
                  dispatch(
                    openInheritanceGoldPlanPurchaseDialog({
                      devSessionWalletId: wallet.walletId,
                    }),
                  )
                }
              >
                {`Dev: checkout ${wallet.walletName}`}
              </Button>
            ))}
          </Flex>
        )}
        <Container width="100%" justify="space-between" pt={4}>
          <Button
            variant="icon"
            icon={<ArrowBackGoldenIcon />}
            onClick={onBack}
          />
          <Flex width="100%" justify="center">
            <Typography variant="h2" $fontWeight="medium">
              {strings.title}
            </Typography>
          </Flex>
        </Container>
        <Container $flex={1}>
          <Flex gap={24}>
            {showSilverPlan && (
              <PlanCard
                type="silver"
                heading={lang.strings.inheritance.plans.silver.title}
                description={lang.strings.inheritance.plans.silver.description}
                buttonText={strings.plans.buttonText}
                features={SilverPlanFeatures}
                onClick={openSilverPlanSetup}
              />
            )}
            <PlanCard
              type="gold"
              heading={lang.strings.inheritance.plans.gold.title}
              description={lang.strings.inheritance.plans.gold.description}
              buttonText={strings.plans.buttonText}
              features={GoldPlanFeatures}
              popularTagText={strings.plans.popularTagText}
              onClick={openGoldPlanSetup}
            />
          </Flex>
        </Container>
      </Container>
    </InheritancePageLayout>
  );
};
