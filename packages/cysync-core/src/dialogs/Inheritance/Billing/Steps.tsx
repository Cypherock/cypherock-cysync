import {
  AlertBox,
  BillingSummaryRow,
  Flex,
  LangDisplay,
  parseLangTemplate,
  Typography,
  YearsStepper,
} from '@cypherock/cysync-ui';
import React from 'react';

import { LoaderDialog } from '~/components';
import { formatBillingCard, previewActiveUntil } from '~/services';
import { selectLanguage, useAppSelector } from '~/store';

import {
  InheritanceBillingActionMap,
  useInheritanceBillingDialog,
} from './context';

import { BillingPanel } from '../components';
import { useBillingFormatters } from '../hooks';

const DIALOG_WIDTH = 560;

const useBillingDialogValues = () => {
  const lang = useAppSelector(selectLanguage);
  const ctx = useInheritanceBillingDialog();
  const format = useBillingFormatters(
    ctx.billing?.currency ?? ctx.billingConfig.currency,
  );

  return {
    lang,
    strings: lang.strings.inheritanceBilling,
    ctx,
    format,
    price: format.amount(
      ctx.billing?.amount ?? ctx.billingConfig.renewalAmount,
    ),
    date: format.date(ctx.expireAt),
    card: formatBillingCard(ctx.billing?.card),
  };
};

export const Confirm = () => {
  const { lang, strings, ctx, format, price, date, card } =
    useBillingDialogValues();
  const { action, walletName, isSubmitting, onClose, onConfirm } = ctx;

  if (action === InheritanceBillingActionMap.updateCard) {
    return <LoaderDialog />;
  }

  if (action === InheritanceBillingActionMap.turnOff) {
    return (
      <BillingPanel
        variant="plain"
        width={DIALOG_WIDTH}
        title={strings.turnOff.title}
        subtext={parseLangTemplate(strings.turnOff.subtext, {
          walletName,
          date,
        })}
        secondaryButton={{
          text: strings.turnOff.buttons.turnOff,
          onClick: onConfirm,
          isLoading: isSubmitting,
          disabled: isSubmitting,
        }}
        primaryButton={{
          text: strings.turnOff.buttons.keep,
          onClick: onClose,
          disabled: isSubmitting,
        }}
      >
        <Flex direction="column" gap={8} width="100%">
          {strings.turnOff.points.map(point => (
            <Typography key={point} $fontSize={14} color="muted">
              • <LangDisplay text={point} />
            </Typography>
          ))}
        </Flex>
      </BillingPanel>
    );
  }

  if (action === InheritanceBillingActionMap.turnOn) {
    return (
      <BillingPanel
        variant="plain"
        width={DIALOG_WIDTH}
        title={strings.turnOn.title}
        subtext={
          card
            ? parseLangTemplate(strings.turnOn.subtext, {
                walletName,
                price,
                card,
                date,
              })
            : parseLangTemplate(strings.offer.body, { price, date })
        }
        secondaryButton={{
          text: lang.strings.buttons.cancel,
          onClick: onClose,
          disabled: isSubmitting,
        }}
        primaryButton={{
          text: strings.turnOn.button,
          onClick: onConfirm,
          isLoading: isSubmitting,
          disabled: isSubmitting,
        }}
      />
    );
  }

  const { billingConfig, years, setYears, paymentFailure } = ctx;
  const isRenew = action === InheritanceBillingActionMap.renew;
  const copy = isRenew ? strings.renew : strings.addYears;
  const preview = previewActiveUntil(
    billingConfig.extendsFrom,
    years,
    Date.now(),
  );
  const previewDate = format.date(preview.date);
  const yearPrice = format.amount(billingConfig.pricePerYear);

  const rows: BillingSummaryRow[] = [
    {
      label: strings.checkout.card.totalLabel,
      value: billingConfig.isLoaded
        ? format.amount(billingConfig.pricePerYear * years)
        : '—',
    },
    // An active plan extends from a date only the server knows, so no date is
    // shown until the config has arrived.
    ...(isRenew || billingConfig.isLoaded
      ? [
          {
            label: strings.success.activeUntil,
            value: preview.isApproximate
              ? parseLangTemplate(strings.checkout.card.approximateDate, {
                  date: previewDate,
                })
              : previewDate,
          },
        ]
      : []),
  ];

  return (
    <BillingPanel
      variant="plain"
      width={DIALOG_WIDTH}
      title={copy.title}
      subtext={parseLangTemplate(copy.subtext, {
        walletName,
        price: yearPrice,
      })}
      rows={rows}
      footnote={strings.checkout.card.footnote}
      secondaryButton={{
        text: lang.strings.buttons.cancel,
        onClick: onClose,
        disabled: isSubmitting,
      }}
      primaryButton={{
        text: paymentFailure
          ? strings.checkout.card.retryButton
          : strings.addYears.button,
        onClick: onConfirm,
        isLoading: isSubmitting || ctx.isRecheckingPlan,
        disabled:
          isSubmitting ||
          ctx.isRecheckingPlan ||
          !billingConfig.isLoaded ||
          paymentFailure === 'unapplied',
      }}
    >
      {paymentFailure && (
        <AlertBox
          variant="warning"
          alert={strings.checkout[paymentFailure].title}
          subAlert={
            paymentFailure === 'cancelled'
              ? undefined
              : strings.checkout[paymentFailure].subtext
          }
        />
      )}
      <Flex justify="space-between" align="center" width="100%" gap={16}>
        <Typography $fontSize={14}>
          {strings.checkout.card.durationLabel}
        </Typography>
        <YearsStepper
          value={years}
          min={billingConfig.minYears}
          max={billingConfig.maxYears}
          label={format.years(years)}
          onChange={setYears}
          disabled={isSubmitting}
        />
      </Flex>
    </BillingPanel>
  );
};

export const Waiting = () => {
  const { strings, ctx, format, price, date } = useBillingDialogValues();
  const {
    action,
    billingConfig,
    years,
    expireAt,
    sessionAmount,
    onReopen,
    onCancelSession,
  } = ctx;

  const buttons = {
    secondaryButton: {
      text: strings.waiting.buttons.cancel,
      onClick: onCancelSession,
      isLoading: ctx.isCancelling,
      disabled: ctx.isCancelling,
    },
    primaryButton: {
      text: strings.waiting.buttons.reopenPage,
      onClick: onReopen,
    },
  };

  if (
    action === InheritanceBillingActionMap.addYears ||
    action === InheritanceBillingActionMap.renew
  ) {
    return (
      <BillingPanel
        variant="waiting"
        width={DIALOG_WIDTH}
        title={strings.waiting.payment.title}
        subtext={strings.waiting.payment.subtext}
        rows={[
          {
            label: strings.waiting.rows.yearsAdded,
            value: format.years(years),
          },
          {
            label: strings.waiting.rows.total,
            value: format.amount(
              sessionAmount ?? billingConfig.pricePerYear * years,
            ),
          },
        ]}
        {...buttons}
      />
    );
  }

  if (action === InheritanceBillingActionMap.updateCard) {
    return (
      <BillingPanel
        variant="waiting"
        width={DIALOG_WIDTH}
        title={strings.updateCard.waiting.title}
        subtext={strings.updateCard.waiting.subtext}
        {...buttons}
      />
    );
  }

  return (
    <BillingPanel
      variant="waiting"
      width={DIALOG_WIDTH}
      title={strings.waiting.saveCard.title}
      subtext={
        expireAt
          ? parseLangTemplate(strings.waiting.saveCard.subtext, { date })
          : strings.waiting.saveCard.subtextNoDate
      }
      rows={[
        { label: strings.waiting.rows.chargedToday, value: format.amount(0) },
        ...(expireAt
          ? [
              {
                label: parseLangTemplate(strings.waiting.rows.from, { date }),
                value: parseLangTemplate(strings.waiting.rows.perYear, {
                  price,
                }),
              },
            ]
          : []),
      ]}
      {...buttons}
    />
  );
};

export const Success = () => {
  const { lang, strings, ctx, date, card } = useBillingDialogValues();
  const { action, onClose, isAutoRenewRefused } = ctx;

  const copy = {
    [InheritanceBillingActionMap.turnOff]: {
      title: strings.turnOff.done.title,
      subtext: parseLangTemplate(strings.turnOff.done.subtext, { date }),
    },
    [InheritanceBillingActionMap.turnOn]: isAutoRenewRefused
      ? {
          title: strings.turnOff.done.title,
          subtext: strings.success.cardNotSupported,
        }
      : {
          title: strings.autoRenewOn.title,
          subtext: strings.autoRenewOn.subtext,
        },
    [InheritanceBillingActionMap.updateCard]: {
      title: strings.updateCard.done.title,
      subtext: card
        ? parseLangTemplate(strings.updateCard.done.subtext, { card })
        : undefined,
    },
    [InheritanceBillingActionMap.addYears]: {
      title: strings.addYears.done.title,
      subtext: parseLangTemplate(strings.addYears.done.subtext, { date }),
    },
    [InheritanceBillingActionMap.renew]: {
      title: strings.renew.done.title,
      subtext: parseLangTemplate(strings.renew.done.subtext, { date }),
    },
  }[action];

  return (
    <BillingPanel
      variant={
        action === InheritanceBillingActionMap.turnOn && isAutoRenewRefused
          ? 'plain'
          : 'success'
      }
      width={DIALOG_WIDTH}
      title={copy.title}
      subtext={copy.subtext}
      primaryButton={{ text: lang.strings.buttons.done, onClick: onClose }}
    />
  );
};
