import { parseLangTemplate } from '@cypherock/cysync-ui';
import React from 'react';

import { selectLanguage, useAppSelector } from '~/store';

import { BillingPanel } from '../../../components';
import { useBillingFormatters } from '../../../hooks';
import { useInheritanceGoldPlanPurchaseDialog } from '../../context';

export const CheckoutWaiting = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.waiting;

  const {
    billingConfig,
    years,
    autoRenew,
    reopenCardCheckout,
    cancelCardCheckout,
    isCancellingCardCheckout,
  } = useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);

  return (
    <BillingPanel
      variant="waiting"
      title={strings.payment.title}
      subtext={strings.payment.subtext}
      rows={[
        {
          label: strings.rows.plan,
          value: parseLangTemplate(strings.rows.planWithDuration, {
            duration: format.years(years),
          }),
        },
        {
          label: strings.rows.total,
          value: format.amount(billingConfig.pricePerYear * years),
        },
        {
          label: strings.rows.autoRenew,
          value: autoRenew ? strings.rows.on : strings.rows.off,
        },
      ]}
      secondaryButton={{
        text: strings.buttons.cancelAndGoBack,
        onClick: cancelCardCheckout,
        isLoading: isCancellingCardCheckout,
        disabled: isCancellingCardCheckout,
      }}
      primaryButton={{
        text: strings.buttons.reopenPayment,
        onClick: reopenCardCheckout,
      }}
    />
  );
};
