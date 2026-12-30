import { parseLangTemplate } from '@cypherock/cysync-ui';
import React from 'react';

import { selectLanguage, useAppSelector } from '~/store';

import { BillingPanel } from '../../../components';
import { useBillingFormatters } from '../../../hooks';
import { useInheritanceGoldPlanPurchaseDialog } from '../../context';

export const SaveCardWaiting = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.waiting;

  const {
    billingConfig,
    activationDetails,
    reopenSaveCard,
    cancelSaveCard,
    isCancellingSaveCard,
  } = useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);
  const expireAt = activationDetails?.expireAt;

  return (
    <BillingPanel
      variant="waiting"
      title={strings.saveCard.title}
      subtext={
        expireAt
          ? parseLangTemplate(strings.saveCard.subtext, {
              date: format.date(expireAt),
            })
          : strings.saveCard.subtextNoDate
      }
      rows={[
        { label: strings.rows.plan, value: strings.rows.planGold },
        { label: strings.rows.chargedToday, value: format.amount(0) },
        ...(expireAt
          ? [
              {
                label: parseLangTemplate(strings.rows.from, {
                  date: format.date(expireAt),
                }),
                value: parseLangTemplate(strings.rows.perYear, {
                  price: format.amount(billingConfig.renewalAmount),
                }),
              },
            ]
          : []),
      ]}
      secondaryButton={{
        text: strings.buttons.cancel,
        onClick: cancelSaveCard,
        isLoading: isCancellingSaveCard,
        disabled: isCancellingSaveCard,
      }}
      primaryButton={{
        text: strings.buttons.reopenPage,
        onClick: reopenSaveCard,
      }}
    />
  );
};
