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

type CheckoutStrings = ReturnType<
  typeof selectLanguage
>['strings']['inheritanceBilling']['checkout'];

const useCheckoutStrings = () =>
  useAppSelector(selectLanguage).strings.inheritanceBilling.checkout;

const getCodeErrorSubtext = (
  error: {
    subtext: string;
    isForDifferentPlan?: boolean;
    isServerRefusal?: boolean;
  },
  strings: CheckoutStrings,
) => {
  if (error.isServerRefusal) return error.subtext;

  return error.isForDifferentPlan
    ? strings.code.error.differentPlanSubtext
    : strings.code.error.subtext;
};

const CardPaymentOption: React.FC<{
  activeUntil: string;
  isBusy: boolean;
  onSelect: () => void;
}> = ({ activeUntil, isBusy, onSelect }) => {
  const strings = useCheckoutStrings();
  const {
    billingConfig,
    paymentMethod,
    years,
    setYears,
    autoRenew,
    setAutoRenew,
  } = useInheritanceGoldPlanPurchaseDialog();
  const format = useBillingFormatters(billingConfig.currency);
  const price = format.amount(billingConfig.pricePerYear);

  return (
    <PaymentOption
      title={strings.card.title}
      trailing={
        <Typography $fontSize={12} color="muted">
          {strings.card.brands}
        </Typography>
      }
      isSelected={paymentMethod === 'card'}
      onSelect={onSelect}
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
};

interface ICodeState {
  value: string;
  isValid: boolean;
  activeUntil?: string;
  onChange: (value: string) => void;
  onApply: () => void;
  onRemove: () => void;
}

const CodePaymentOption: React.FC<{
  code: ICodeState;
  isBusy: boolean;
  onSelect: () => void;
}> = ({ code, isBusy, onSelect }) => {
  const strings = useCheckoutStrings();
  const {
    paymentMethod,
    isApplyingCoupon,
    applyingCouponError,
    couponDuration,
    isActivatingCoupon,
  } = useInheritanceGoldPlanPurchaseDialog();

  return (
    <PaymentOption
      title={strings.code.title}
      subtitle={strings.code.subtitle}
      isSelected={paymentMethod === 'code'}
      onSelect={onSelect}
      disabled={isBusy}
    >
      <CouponInput
        width="full"
        isApplied={code.isValid}
        isInvalid={Boolean(applyingCouponError)}
        value={code.value}
        onApply={code.onApply}
        onDelete={code.onRemove}
        onChange={code.onChange}
        appliedText={strings.code.applied}
        applyButtonText={strings.code.apply}
        placeholderText={strings.code.placeholder}
        isLoading={isApplyingCoupon}
        disabled={isActivatingCoupon}
        couponLength={COUPON_LENGTH}
        autoFocus
      />
      {code.isValid && (
        <Flex justify="space-between" gap={16}>
          <Typography $fontSize={12} color="muted">
            {strings.code.durationLabel}
          </Typography>
          <Typography $fontSize={12}>
            {code.activeUntil ? (
              <LangDisplay
                text={strings.code.durationValue}
                variables={{ duration: couponDuration, date: code.activeUntil }}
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
            {applyingCouponError.isServerRefusal
              ? applyingCouponError.heading
              : strings.code.error.heading}
          </Typography>
          <Typography $fontSize={12} color="muted">
            {getCodeErrorSubtext(applyingCouponError, strings)}
          </Typography>
        </Flex>
      )}
    </PaymentOption>
  );
};

const CheckoutFooter: React.FC<{
  isValidCoupon: boolean;
  onActivate: () => void;
}> = ({ isValidCoupon, onActivate }) => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.checkout;
  const {
    billingConfig,
    isCardPaymentAvailable,
    paymentMethod,
    startCardCheckout,
    isStartingCardCheckout,
    checkoutFailure,
    isActivatingCoupon,
  } = useInheritanceGoldPlanPurchaseDialog();
  const isPayingByCard = paymentMethod === 'card' && isCardPaymentAvailable;

  return (
    <Flex direction="column" align="center" gap={16}>
      {isPayingByCard ? (
        <Button
          onClick={startCardCheckout}
          disabled={
            isStartingCardCheckout ||
            !billingConfig.isLoaded ||
            checkoutFailure === 'unapplied'
          }
          isLoading={isStartingCardCheckout}
        >
          {checkoutFailure ? strings.card.retryButton : strings.card.button}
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
      {isPayingByCard && (
        <Typography $fontSize={12} color="muted" $textAlign="center">
          <LangDisplay text={strings.card.footnote} />
        </Typography>
      )}
    </Flex>
  );
};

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
    isStartingCardCheckout,
    checkoutFailure,
    clearCheckoutFailure,
    applyCoupon,
    removeCoupon,
    couponDuration,
    couponExpiryDate,
    isActivatingCoupon,
    activateCoupon,
  } = useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);

  const [tempCoupon, setTempCoupon] = useState('');
  const [isValidCoupon, setIsValidCoupon] = useState(false);
  const [isPlanActivated, setIsPlanActivated] = useState(false);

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

  const code: ICodeState = {
    value: tempCoupon,
    isValid: isValidCoupon,
    activeUntil: codeActiveUntil,
    onChange: setTempCoupon,
    onApply,
    onRemove,
  };

  const cardOption = (
    <CardPaymentOption
      key="card"
      activeUntil={activeUntil}
      isBusy={isBusy}
      onSelect={() => selectMethod('card')}
    />
  );

  const codeOption = (
    <CodePaymentOption
      key="code"
      code={code}
      isBusy={isBusy}
      onSelect={() => selectMethod('code')}
    />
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

  return (
    <Layout
      footerComponent={
        <CheckoutFooter isValidCoupon={isValidCoupon} onActivate={onActivate} />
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
