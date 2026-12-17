import {
  BillingDetailsCardProps,
  ClockIcon,
  parseLangTemplate,
  WalletIcon,
} from '@cypherock/cysync-ui';
import {
  IInheritancePlan,
  InheritanceBillingStatusMap,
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
import { formatBillingCard, getDaysLeft } from '~/services';
import { getInheritanceDevSessionWallet } from '~/services/inheritance/devSession';
import {
  IInheritancePlanDetails,
  resetInheritancePlanAccess,
  selectLanguage,
  useAppDispatch,
  useAppSelector,
} from '~/store';

export interface IPlanBillingView {
  card?: BillingDetailsCardProps;
  expiryLabel?: string;
  isExpiryDanger?: boolean;
}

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

    const strings = lang.strings.inheritanceBilling.card;
    const { walletDetails } = lang.strings.inheritance.planDetails;

    const open = (action: InheritanceBillingAction) => () => {
      dispatch(
        openInheritanceBillingDialog({ walletId: plan.walletId, action }),
      );
    };

    const now = Date.now();
    const date = format.date(expireAt);
    const cardText = formatBillingCard(billing?.card);
    const price = format.amount(billing?.amount ?? billingConfig.renewalAmount);

    const status = billing?.status;
    const isLapsed =
      status === InheritanceBillingStatusMap.lapsed ||
      (status !== InheritanceBillingStatusMap.paymentFailed &&
        Boolean(expireAt && expireAt < now));

    if (isLapsed) {
      return {
        expiryLabel: walletDetails.expiresOn,
        isExpiryDanger: true,
        card: {
          title: strings.title,
          statusText: strings.status.lapsed,
          statusVariant: 'error',
          fields: [
            {
              label: strings.fields.expiredOn,
              icon: ClockIcon,
              value: date,
              isDanger: true,
            },
            {
              label: strings.fields.paymentCard,
              icon: WalletIcon,
              value: cardText ?? strings.fields.noCard,
            },
          ],
          actions: [{ text: strings.actions.renew, onClick: open('renew') }],
        },
      };
    }

    if (status === InheritanceBillingStatusMap.paymentFailed) {
      const graceEndsAt = billing?.graceEndsAt ?? expireAt;

      return {
        expiryLabel: walletDetails.expiresOn,
        isExpiryDanger: true,
        card: {
          title: strings.title,
          statusText: strings.status.failed,
          statusVariant: 'error',
          fields: [
            {
              label: strings.fields.nextCharge,
              icon: ClockIcon,
              value: graceEndsAt
                ? parseLangTemplate(strings.fields.retrying, {
                    days: getDaysLeft(graceEndsAt, now),
                  })
                : strings.paymentFailedLabel,
              isDanger: true,
            },
            {
              label: strings.fields.paymentCard,
              icon: WalletIcon,
              value: cardText
                ? parseLangTemplate(strings.fields.declined, { card: cardText })
                : strings.fields.noCard,
              isDanger: true,
            },
            {
              label: strings.fields.graceEnds,
              icon: ClockIcon,
              value: format.date(graceEndsAt),
            },
          ],
          actions: [
            { text: strings.actions.updateCard, onClick: open('updateCard') },
          ],
          secondaryAction: {
            text: strings.actions.turnOff,
            onClick: open('turnOff'),
          },
        },
      };
    }

    if (billing?.autoRenew) {
      return {
        expiryLabel: walletDetails.renewsOn,
        isExpiryDanger: false,
        card: {
          title: strings.title,
          statusText: strings.status.on,
          statusVariant: 'success',
          fields: [
            {
              label: strings.fields.nextCharge,
              icon: ClockIcon,
              value: parseLangTemplate(strings.fields.nextChargeValue, {
                price,
                date: format.date(billing.nextChargeAt ?? expireAt),
              }),
            },
            {
              label: strings.fields.paymentCard,
              icon: WalletIcon,
              value: cardText ?? strings.fields.noCard,
            },
            {
              label: strings.fields.activeUntil,
              icon: ClockIcon,
              value: date,
            },
          ],
          actions: [
            {
              text: cardText
                ? strings.actions.updateCard
                : strings.actions.addCard,
              onClick: open('updateCard'),
            },
            { text: strings.actions.addYears, onClick: open('addYears') },
          ],
          secondaryAction: {
            text: strings.actions.turnOff,
            onClick: open('turnOff'),
          },
        },
      };
    }

    return {
      expiryLabel: walletDetails.expiresOn,
      isExpiryDanger: true,
      card: {
        title: strings.title,
        statusText: strings.status.off,
        statusVariant: 'muted',
        fields: [
          {
            label: strings.fields.renewal,
            icon: ClockIcon,
            value: parseLangTemplate(strings.fields.renewalOff, { date }),
          },
          {
            label: strings.fields.paymentCard,
            icon: WalletIcon,
            value: cardText ?? strings.fields.noCard,
          },
        ],
        actions: [
          { text: strings.actions.turnOn, onClick: open('turnOn') },
          { text: strings.actions.addYears, onClick: open('addYears') },
        ],
      },
    };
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
