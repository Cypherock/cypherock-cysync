import {
  AlertBox,
  BillingSummaryRow,
  parseLangTemplate,
} from '@cypherock/cysync-ui';
import React, { useMemo } from 'react';

import { formatBillingCard } from '~/services';
import { selectLanguage, useAppSelector } from '~/store';

import { BillingPanel } from '../../../components';
import { useBillingFormatters } from '../../../hooks';
import { useInheritanceGoldPlanPurchaseDialog } from '../../context';

export const PaymentSuccess = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.success;

  const { onClose, billingConfig, years, autoRenew, activationDetails } =
    useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);

  const rows = useMemo<BillingSummaryRow[]>(() => {
    const billing = activationDetails?.billing;
    const expiry = format.date(activationDetails?.expireAt);

    const paidAmount = format.amount(
      activationDetails?.paidAmount ?? billingConfig.pricePerYear * years,
      activationDetails?.paidCurrency,
    );
    const paidCard = formatBillingCard(activationDetails?.paidCard);

    const isAutoRenewOn = billing?.autoRenew ?? autoRenew;

    return [
      { label: strings.activeUntil, value: expiry },
      {
        label: strings.paidToday,
        value: paidCard
          ? parseLangTemplate(strings.paidWithCard, {
              amount: paidAmount,
              card: paidCard,
            })
          : paidAmount,
      },
      {
        label: strings.autoRenew,
        value: parseLangTemplate(
          isAutoRenewOn ? strings.autoRenewOn : strings.autoRenewOff,
          {
            price: format.amount(
              billing?.amount ?? billingConfig.renewalAmount,
              billing?.currency,
            ),
            date: format.date(
              billing?.nextChargeAt ?? activationDetails?.expireAt,
            ),
          },
        ),
      },
    ];
  }, [activationDetails, billingConfig, years, autoRenew, format, strings]);

  return (
    <BillingPanel
      variant="success"
      title={strings.title}
      subtext={strings.subtext}
      rows={rows}
      footnote={strings.footnote}
      primaryButton={{ text: lang.strings.buttons.done, onClick: onClose }}
      withConfetti
    >
      {activationDetails?.isAutoRenewRefused && (
        <AlertBox variant="warning" alert={strings.cardNotSupported} />
      )}
    </BillingPanel>
  );
};
