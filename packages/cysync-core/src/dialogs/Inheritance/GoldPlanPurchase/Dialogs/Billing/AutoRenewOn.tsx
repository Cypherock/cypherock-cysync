import { BillingSummaryRow, parseLangTemplate } from '@cypherock/cysync-ui';
import React, { useMemo } from 'react';

import { formatBillingCard } from '~/services';
import { selectLanguage, useAppSelector } from '~/store';

import { BillingPanel } from '../../../components';
import { useBillingFormatters } from '../../../hooks';
import { useInheritanceGoldPlanPurchaseDialog } from '../../context';

export const AutoRenewOn = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.autoRenewOn;

  const { onClose, billingConfig, activationDetails } =
    useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);

  const rows = useMemo<BillingSummaryRow[]>(() => {
    const billing = activationDetails?.billing;
    const card = formatBillingCard(billing?.card);
    const firstChargeAt = billing?.nextChargeAt ?? activationDetails?.expireAt;

    return [
      {
        label: strings.activeUntil,
        value: format.date(activationDetails?.expireAt),
      },
      ...(card ? [{ label: strings.card, value: card }] : []),
      ...(firstChargeAt
        ? [
            {
              label: strings.firstCharge,
              value: parseLangTemplate(strings.firstChargeValue, {
                price: format.amount(
                  billing?.amount ?? billingConfig.renewalAmount,
                  billing?.currency,
                ),
                date: format.date(firstChargeAt),
              }),
            },
          ]
        : []),
    ];
  }, [activationDetails, billingConfig, format, strings]);

  if (activationDetails?.isAutoRenewRefused) {
    return (
      <BillingPanel
        variant="plain"
        title={lang.strings.inheritanceBilling.turnOff.done.title}
        subtext={lang.strings.inheritanceBilling.success.cardNotSupported}
        primaryButton={{ text: lang.strings.buttons.done, onClick: onClose }}
      />
    );
  }

  return (
    <BillingPanel
      variant="success"
      title={strings.title}
      subtext={strings.subtext}
      rows={rows}
      footnote={strings.footnote}
      primaryButton={{ text: lang.strings.buttons.done, onClick: onClose }}
    />
  );
};
