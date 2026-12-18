import {
  BillingDetailsCardProps,
  ClockIcon,
  parseLangTemplate,
  WalletIcon,
} from '@cypherock/cysync-ui';
import {
  IInheritancePlanBilling,
  InheritanceBillingStatusMap,
} from '@cypherock/db-interfaces';

import { InheritanceBillingAction } from '~/dialogs/Inheritance/Billing/context';
import { useBillingFormatters } from '~/dialogs/Inheritance/hooks';
import { formatBillingCard, getDaysLeft } from '~/services';
import { ILangState } from '~/store';

export interface IPlanBillingView {
  card?: BillingDetailsCardProps;
  expiryLabel?: string;
  isExpiryDanger?: boolean;
}

export interface IPlanBillingViewParams {
  lang: ILangState;
  billing: IInheritancePlanBilling;
  expireAt?: number;
  renewalAmount: number;
  format: ReturnType<typeof useBillingFormatters>;
  now: number;
  open: (action: InheritanceBillingAction) => () => void;
}

const getTexts = (params: IPlanBillingViewParams) => ({
  strings: params.lang.strings.inheritanceBilling.card,
  walletDetails: params.lang.strings.inheritance.planDetails.walletDetails,
  date: params.format.date(params.expireAt),
  cardText: formatBillingCard(params.billing.card),
});

const isPlanLapsed = ({ billing, expireAt, now }: IPlanBillingViewParams) =>
  billing.status === InheritanceBillingStatusMap.lapsed ||
  (billing.status !== InheritanceBillingStatusMap.paymentFailed &&
    Boolean(expireAt && expireAt < now));

const buildLapsedView = (params: IPlanBillingViewParams): IPlanBillingView => {
  const { strings, walletDetails, date, cardText } = getTexts(params);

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
      actions: [{ text: strings.actions.renew, onClick: params.open('renew') }],
    },
  };
};

const buildPaymentFailedView = (
  params: IPlanBillingViewParams,
): IPlanBillingView => {
  const { strings, walletDetails, cardText } = getTexts(params);
  const { billing, expireAt, format, now, open } = params;
  const graceEndsAt = billing.graceEndsAt ?? expireAt;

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
};

const buildAutoRenewOnView = (
  params: IPlanBillingViewParams,
): IPlanBillingView => {
  const { strings, walletDetails, date, cardText } = getTexts(params);
  const { billing, expireAt, format, open } = params;
  const price = format.amount(billing.amount ?? params.renewalAmount);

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
          text: cardText ? strings.actions.updateCard : strings.actions.addCard,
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
};

const buildAutoRenewOffView = (
  params: IPlanBillingViewParams,
): IPlanBillingView => {
  const { strings, walletDetails, date, cardText } = getTexts(params);
  const { open } = params;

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
};

export const buildPlanBillingView = (
  params: IPlanBillingViewParams,
): IPlanBillingView => {
  if (isPlanLapsed(params)) return buildLapsedView(params);

  if (params.billing.status === InheritanceBillingStatusMap.paymentFailed) {
    return buildPaymentFailedView(params);
  }

  return params.billing.autoRenew
    ? buildAutoRenewOnView(params)
    : buildAutoRenewOffView(params);
};
