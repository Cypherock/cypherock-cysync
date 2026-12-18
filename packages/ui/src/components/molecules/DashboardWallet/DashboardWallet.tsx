import React, { FC, useState, useEffect } from 'react';
import { CircularProgressbar, buildStyles } from 'react-circular-progressbar';

import 'react-circular-progressbar/dist/styles.css';

import {
  SetupCoverPlusImage,
  ProgressbarWrapper,
  Container,
  StyledExpiredPlanIcon,
  StyledExpiredClockIcon,
  Flex,
  Type,
  Expiring,
  TimerContainer,
  TimerText,
  TimerHead,
  TimerSubtitle,
  WalletNameContainer,
  WalletNameText,
  WalletNameHoverText,
  TransitionTextWrapper,
  TransitionText,
  TransitionTextSubtitle,
  SetupCoverContainer,
  SetupCoverText,
  StyledExpiringPlanIcon,
  PayNowChip,
} from './DashbboardWallet.styled';
import {
  calculateHoverText,
  DashboardWalletBillingState,
  getBillingDisplay,
  getBackgroundImage,
  getExpiringText,
  getPathColor,
  getTimerHeadText,
  getTypeText,
  updateProgressAndHover,
} from './utils';

import { useTheme } from '../../../themes';
import { WidthProps } from '../../utils';

import { format } from 'date-fns';

export interface DashboardWalletProps extends WidthProps {
  isNone: boolean;
  type: 'silver' | 'gold';
  isExpiring: boolean;
  isExpired: boolean;
  isPaymentPending: boolean;
  name: string;
  lang: {
    dashboard: {
      wallet: {
        renewNow: string;
        buyNow: string;
        created: string;
        expiredOn: string;
        expiresIn: string;
        expiry: string;
        expiring: string;
        expired: string;
        pending: string;
        silver: string;
        gold: string;
        hours: string;
        setupCover: string;
        renews?: string;
        expires?: string;
        failed?: string;
        days?: string;
        daysLeft?: string;
        payNow?: string;
      };
    };
  };
  startDate: number;
  expiryDate: number;
  onClick?: () => void;
  billingState?: DashboardWalletBillingState;
  billingDaysLeft?: number;
  onPayNow?: () => void;
}

const PlanStatusIcons: FC<{
  icon?: string;
  hasBillingDisplay: boolean;
  isExpiring: boolean;
  isExpired: boolean;
}> = ({ icon, hasBillingDisplay, isExpiring, isExpired }) => {
  const showExpiring = hasBillingDisplay
    ? icon === 'expiring'
    : isExpiring && !isExpired;
  const showExpired = hasBillingDisplay ? icon === 'alert' : isExpired;

  return (
    <>
      {showExpiring && <StyledExpiringPlanIcon />}
      {showExpired && <StyledExpiredPlanIcon />}
    </>
  );
};

PlanStatusIcons.defaultProps = {
  icon: undefined,
};

const PayNowButton: FC<{ label?: string; onPayNow?: () => void }> = ({
  label,
  onPayNow,
}) => {
  if (!onPayNow || !label) return null;

  return (
    <PayNowChip
      type="button"
      onClick={e => {
        e.stopPropagation();
        onPayNow();
      }}
    >
      {label}
    </PayNowChip>
  );
};

PayNowButton.defaultProps = {
  label: undefined,
  onPayNow: undefined,
};

export const DashboardWallet: FC<DashboardWalletProps> = ({
  isNone,
  type,
  isExpiring,
  isExpired,
  isPaymentPending,
  name,
  lang,
  startDate,
  expiryDate,
  onClick,
  billingState,
  billingDaysLeft,
  onPayNow,
  ...restProps
}) => {
  const [isHover, setIsHover] = useState(false);
  const [progress, setProgress] = useState({ value: 0, rotation: 0 });
  const theme = useTheme();
  const hoverText = calculateHoverText(
    isExpiring,
    isExpired,
    isPaymentPending,
    name,
    lang,
  );
  const disableAnimation = name === hoverText;
  const [hoverProgress, setHoverProgress] = useState({ value: 0, rotation: 0 });
  const billingDisplay = getBillingDisplay({
    billingState,
    billingDaysLeft,
    lang,
    theme,
  });

  useEffect(() => {
    updateProgressAndHover({
      startDate,
      expiryDate,
      isExpired,
      isPaymentPending,
      setProgress,
      setHoverProgress,
    });
  }, [startDate, expiryDate, isExpired, isPaymentPending]);

  return (
    <Container
      $isHover={isHover}
      $backgroundImage={getBackgroundImage(
        isHover,
        isExpired,
        type,
        isExpiring,
        isPaymentPending,
      )}
      $isNone={isNone}
      onMouseEnter={() => setIsHover(true)}
      onMouseLeave={() => setIsHover(false)}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') setIsHover(true);
      }}
      {...restProps}
    >
      {isNone && (
        <SetupCoverContainer>
          <SetupCoverPlusImage $isHover={isHover} />
          <SetupCoverText $isHover={isHover}>
            {lang.dashboard.wallet.setupCover}
          </SetupCoverText>
        </SetupCoverContainer>
      )}
      {!isNone && (
        <>
          <Flex $isHover={isHover}>
            <Type type={type} $isHover={isHover}>
              {getTypeText(type, lang)}
            </Type>
            <Expiring $isHover={isHover} $disableTransform={isExpired}>
              {getExpiringText(isExpiring, isExpired, lang)}
            </Expiring>
          </Flex>
          <TimerContainer $isHover={isHover}>
            <ProgressbarWrapper>
              <CircularProgressbar
                value={isHover ? hoverProgress.value : progress.value}
                strokeWidth={6}
                styles={buildStyles({
                  pathColor:
                    billingDisplay?.color ??
                    getPathColor(
                      isHover,
                      isExpiring,
                      isExpired,
                      isPaymentPending,
                      theme,
                      type,
                    ),
                  trailColor: theme.palette.background.timer.main,
                  rotation: isHover
                    ? hoverProgress.rotation
                    : progress.rotation,
                  pathTransition:
                    isExpired || isPaymentPending
                      ? 'none'
                      : 'all 0.4s ease-in-out 0s',
                })}
              />
            </ProgressbarWrapper>
            <TimerText $isHover={isHover}>
              <TransitionTextWrapper>
                <TransitionText $isHover={isHover}>
                  <TimerHead
                    $isHover={isHover}
                    $isExpired={isExpired}
                    $isPaymentPending={isPaymentPending}
                  >
                    {getTimerHeadText(
                      isHover,
                      isExpired,
                      isPaymentPending,
                      lang,
                    )}
                  </TimerHead>
                </TransitionText>
                <TransitionText $isHover={!isHover}>
                  <TimerHead
                    $isHover={isHover}
                    $isExpired={isExpired}
                    $isPaymentPending={isPaymentPending}
                  >
                    {billingDisplay?.head ??
                      getTimerHeadText(
                        isHover,
                        isExpired,
                        isPaymentPending,
                        lang,
                      )}
                  </TimerHead>
                </TransitionText>
              </TransitionTextWrapper>
              <TransitionTextWrapper>
                <TransitionTextSubtitle $isHover={isHover}>
                  <TimerSubtitle
                    $isHover={isHover}
                    $isExpiring={isExpiring}
                    $isExpired={isExpired}
                    $isPaymentPending={isPaymentPending}
                  >
                    {format(new Date(startDate), 'dd MMM yyyy')}
                  </TimerSubtitle>
                </TransitionTextSubtitle>
                <TransitionTextSubtitle $isHover={!isHover}>
                  <TimerSubtitle
                    $isHover={isHover}
                    $isExpiring={isExpiring}
                    $isExpired={isExpired}
                    $isPaymentPending={isPaymentPending}
                    $color={isHover ? undefined : billingDisplay?.textColor}
                  >
                    {billingDisplay?.subtitle ??
                      format(new Date(expiryDate), 'dd MMM yyyy')}
                  </TimerSubtitle>
                </TransitionTextSubtitle>
              </TransitionTextWrapper>
            </TimerText>
          </TimerContainer>
          <PlanStatusIcons
            icon={billingDisplay?.icon}
            hasBillingDisplay={Boolean(billingDisplay)}
            isExpiring={isExpiring}
            isExpired={isExpired}
          />
          {isPaymentPending && (
            <PayNowButton
              label={lang.dashboard.wallet.payNow}
              onPayNow={onPayNow}
            />
          )}
          {isPaymentPending && (
            <StyledExpiredClockIcon fill={theme.palette.info.main} />
          )}
          <WalletNameContainer
            $isHover={isHover}
            $isExpiring={isExpiring && !isExpired}
            $isExpired={isExpired}
            $isPaymentPending={isPaymentPending}
          >
            {disableAnimation && name}
            <WalletNameText
              $isHover={!isHover}
              $disableAnimation={disableAnimation}
            >
              {name}
            </WalletNameText>
            <WalletNameHoverText
              $isHover={isHover}
              $disableAnimation={disableAnimation}
              type={type}
              $isExpiring={isExpiring && !isExpired}
            >
              {hoverText}
            </WalletNameHoverText>
          </WalletNameContainer>
        </>
      )}
    </Container>
  );
};

DashboardWallet.defaultProps = {
  onClick: undefined,
  billingState: undefined,
  billingDaysLeft: undefined,
  onPayNow: undefined,
};
