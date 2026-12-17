import {
  AlertBox,
  AutoRenewRow,
  Button,
  Container,
  CouponInput,
  Divider,
  Flex,
  LangDisplay,
  parseLangTemplate,
  PaymentOption,
  Typography,
  YearsStepper,
} from '@cypherock/cysync-ui';
import React, { useEffect, useMemo, useState } from 'react';

import { constants } from '~/constants';
import { addYearsToTimestamp, previewActiveUntil } from '~/services';
import { selectLanguage, useAppSelector } from '~/store';

import { useBillingFormatters } from '../../../hooks';
import { useInheritanceGoldPlanPurchaseDialog } from '../../context';
import { tabIndicies } from '../../context/useDialogHandler';
import { Layout } from '../../Layout';

const COUPON_LENGTH = 14;

export const CardCheckout = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.checkout;

  const {
    goTo,
    billingConfig,
    isCardPaymentAvailable,
    isBillingRefused,
    paymentMethod,
    setPaymentMethod,
    years,
    setYears,
    autoRenew,
    setAutoRenew,
    startCardCheckout,
    isStartingCardCheckout,
    checkoutFailure,
    clearCheckoutFailure,
    applyCoupon,
    removeCoupon,
    isApplyingCoupon,
    applyingCouponError,
    couponDuration,
    couponExpiryDate,
    isActivatingCoupon,
    activateCoupon,
  } = useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);

  const [tempCoupon, setTempCoupon] = useState('');
  const [isValidCoupon, setIsValidCoupon] = useState(false);
  const [isPlanActivated, setIsPlanActivated] = useState(false);

  const price = format.amount(billingConfig.pricePerYear);
  const activeUntil = useMemo(() => {
    const preview = previewActiveUntil(
      billingConfig.extendsFrom,
      years,
      Date.now(),
    );
    const date = format.date(preview.date);

    return preview.isApproximate
      ? parseLangTemplate(strings.card.approximateDate, { date })
      : date;
  }, [years, format, billingConfig.extendsFrom, strings]);

  const codeActiveUntil = useMemo(() => {
    if (couponExpiryDate) return format.date(couponExpiryDate);

    const couponYears = parseInt(couponDuration.split(' ')[0], 10);
    if (Number.isNaN(couponYears)) return undefined;

    return format.date(addYearsToTimestamp(Date.now(), couponYears));
  }, [couponExpiryDate, couponDuration, format]);

  const onApply = async () => {
    const isValid = await applyCoupon(tempCoupon);
    setIsValidCoupon(isValid);
  };

  const onRemove = () => {
    setTempCoupon('');
    removeCoupon();
    setIsValidCoupon(false);
    setIsPlanActivated(false);
  };

  const onActivate = async () => {
    const isActivated = await activateCoupon();
    setIsPlanActivated(isActivated);
  };

  const selectMethod = (method: 'card' | 'code') => {
    if (method === 'card' && !isCardPaymentAvailable) return;

    clearCheckoutFailure();
    setPaymentMethod(method);
  };

  const onPayWithCrypto = () => {
    window.open(constants.inheritance.goldPlanPurchaseLink, '_blank');
    selectMethod('code');
  };

  useEffect(() => {
    if (isPlanActivated) {
      goTo(tabIndicies.success.tabNumber, tabIndicies.success.dialogs.offer);
    }
  }, [isPlanActivated]);

  const isBusy = isStartingCardCheckout || isActivatingCoupon;

  const cardOption = (
    <PaymentOption
      key="card"
      title={strings.card.title}
      trailing={
        <Typography $fontSize={12} color="muted">
          {strings.card.brands}
        </Typography>
      }
      isSelected={paymentMethod === 'card'}
      onSelect={() => selectMethod('card')}
      disabled={isBusy}
    >
      <Flex justify="space-between" align="center" gap={16}>
        <Flex direction="column" gap={4}>
          <Typography $fontSize={14}>{strings.card.durationLabel}</Typography>
          <Typography $fontSize={12} color="muted">
            <LangDisplay
              text={strings.card.durationSubtext}
              variables={{
                min: billingConfig.minYears,
                max: billingConfig.maxYears,
                price,
              }}
            />
          </Typography>
        </Flex>
        <YearsStepper
          value={years}
          min={billingConfig.minYears}
          max={billingConfig.maxYears}
          label={format.years(years)}
          onChange={setYears}
          disabled={isBusy}
        />
      </Flex>
      <Flex justify="space-between" align="center" gap={16}>
        <Typography $fontSize={14}>{strings.card.totalLabel}</Typography>
        <Flex direction="column" align="flex-end" gap={4}>
          <Typography $fontSize={24} $fontWeight="semibold">
            {billingConfig.isLoaded
              ? format.amount(billingConfig.pricePerYear * years)
              : '—'}
          </Typography>
          <Typography $fontSize={12} color="muted">
            <LangDisplay
              text={strings.card.totalSubtext}
              variables={{
                price,
                duration: format.years(years),
                date: activeUntil,
              }}
            />
          </Typography>
        </Flex>
      </Flex>
      <Divider variant="horizontal" />
      <AutoRenewRow
        title={strings.card.autoRenew.title}
        note={parseLangTemplate(
          autoRenew
            ? strings.card.autoRenew.onNote
            : strings.card.autoRenew.offNote,
          {
            date: activeUntil,
            price: format.amount(billingConfig.renewalAmount),
          },
        )}
        checked={autoRenew}
        onToggle={setAutoRenew}
      />
    </PaymentOption>
  );

  const codeOption = (
    <PaymentOption
      key="code"
      title={strings.code.title}
      subtitle={strings.code.subtitle}
      isSelected={paymentMethod === 'code'}
      onSelect={() => selectMethod('code')}
      disabled={isBusy}
    >
      <CouponInput
        width="full"
        isApplied={isValidCoupon}
        isInvalid={Boolean(applyingCouponError)}
        value={tempCoupon}
        onApply={onApply}
        onDelete={onRemove}
        onChange={setTempCoupon}
        appliedText={strings.code.applied}
        applyButtonText={strings.code.apply}
        placeholderText={strings.code.placeholder}
        isLoading={isApplyingCoupon}
        disabled={isActivatingCoupon}
        couponLength={COUPON_LENGTH}
        autoFocus
      />
      {isValidCoupon && (
        <Flex justify="space-between" gap={16}>
          <Typography $fontSize={12} color="muted">
            {strings.code.durationLabel}
          </Typography>
          <Typography $fontSize={12}>
            {codeActiveUntil ? (
              <LangDisplay
                text={strings.code.durationValue}
                variables={{ duration: couponDuration, date: codeActiveUntil }}
              />
            ) : (
              couponDuration
            )}
          </Typography>
        </Flex>
      )}
      {applyingCouponError && (
        <Flex direction="column" gap={4}>
          <Typography $fontSize={14} color="error">
            {strings.code.error.heading}
          </Typography>
          <Typography $fontSize={12} color="muted">
            {applyingCouponError.isForDifferentPlan
              ? strings.code.error.differentPlanSubtext
              : strings.code.error.subtext}
          </Typography>
        </Flex>
      )}
    </PaymentOption>
  );

  const cryptoOption = (
    <PaymentOption
      key="crypto"
      title={strings.crypto.title}
      subtitle={strings.crypto.subtitle}
      trailing={
        <Typography $fontSize={12} color="muted">
          {strings.crypto.trailing}
        </Typography>
      }
      isSelected={false}
      onSelect={onPayWithCrypto}
      disabled={isBusy}
    />
  );

  const cardButtonText = checkoutFailure
    ? strings.card.retryButton
    : strings.card.button;

  return (
    <Layout
      footerComponent={
        <Flex direction="column" align="center" gap={16}>
          {paymentMethod === 'card' && isCardPaymentAvailable ? (
            <Button
              onClick={startCardCheckout}
              disabled={
                isStartingCardCheckout ||
                !billingConfig.isLoaded ||
                checkoutFailure === 'unapplied'
              }
              isLoading={isStartingCardCheckout}
            >
              {cardButtonText}
            </Button>
          ) : (
            <Button
              onClick={onActivate}
              disabled={!isValidCoupon || isActivatingCoupon}
              isLoading={isActivatingCoupon}
            >
              {lang.strings.buttons.confirm}
            </Button>
          )}
          {paymentMethod === 'card' && isCardPaymentAvailable && (
            <Typography $fontSize={12} color="muted" $textAlign="center">
              <LangDisplay text={strings.card.footnote} />
            </Typography>
          )}
        </Flex>
      }
    >
      <Container direction="column" gap={4}>
        <Typography $fontSize={20} color="white">
          <LangDisplay text={strings.title} />
        </Typography>
        <Typography $fontSize={16} color="muted" $textAlign="center">
          <LangDisplay text={strings.subtext} />
        </Typography>
      </Container>
      <Flex direction="column" gap={8} width="720px">
        {checkoutFailure && isCardPaymentAvailable && (
          <AlertBox
            variant="warning"
            alert={strings[checkoutFailure].title}
            subAlert={strings[checkoutFailure].subtext}
            mb={1}
          />
        )}
        {isBillingRefused && (
          <AlertBox
            variant="warning"
            alert={strings.cardUnavailable.title}
            subAlert={strings.cardUnavailable.subtext}
            mb={1}
          />
        )}
        {isCardPaymentAvailable ? (
          <>
            {paymentMethod === 'card' ? cardOption : codeOption}
            <Typography $fontSize={12} color="muted" mt={1}>
              {strings.otherWays}
            </Typography>
            {paymentMethod === 'card' ? codeOption : cardOption}
          </>
        ) : (
          codeOption
        )}
        {cryptoOption}
      </Flex>
    </Layout>
  );
};
