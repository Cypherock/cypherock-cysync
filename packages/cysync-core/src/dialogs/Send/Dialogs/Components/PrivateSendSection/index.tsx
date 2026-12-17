import { formatDisplayPrice } from '@cypherock/coin-support-utils';
import {
  Button,
  Container,
  HoudiniLogo,
  LangDisplay,
  Typography,
} from '@cypherock/cysync-ui';
import { BigNumber } from '@cypherock/cysync-utils';
import React from 'react';
import styled, { keyframes } from 'styled-components';

import { fill, formatAmount } from '~/components/PrivateSendTimeline';
import { useCurrency } from '~/context';
import {
  selectCurrentCurrencyPriceInfos,
  selectLanguage,
  useAppSelector,
} from '~/store';

import { PrivateSendDropdown } from './PrivateSendDropdown';

import { useSendDialog } from '../../../context';

export { usePrivateSendAmountError } from './PrivateSendAmountError';
export { PrivateSendInfoModal } from './PrivateSendInfoModal';

const fadeIn = keyframes`
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
`;

const EstimateCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-sizing: border-box;
  width: 100%;
  margin-top: 8px; /* with the 8px container gap = 16px below the dropdown */
  padding: 16px;
  border-radius: 8px;
  background: #27221d;
  border: 1px solid #3c3937;
  animation: ${fadeIn} 200ms ease-out;
`;

const Row = styled.div<{ $top?: boolean }>`
  display: flex;
  justify-content: space-between;
  align-items: ${({ $top }) => ($top ? 'flex-start' : 'center')};
  gap: 12px;
`;

const ValueColumn = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;
`;

const Label = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 13px;
  line-height: 100%;
  letter-spacing: 0%;
  text-align: left;
  color: #8b8682;
`;

const Value = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 14px;
  line-height: 100%;
  letter-spacing: 0%;
  text-align: right;
  color: #ffffff;
`;

const PoweredBy = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 11px;
  line-height: 100%;
  letter-spacing: 0%;
  color: #8b8682;
`;

const Divider = styled.div`
  height: 1px;
  width: 100%;
  background: #3c3937;
`;

const Bar = styled.div<{ $width: number; $height: number }>`
  width: ${({ $width }) => $width}px;
  height: ${({ $height }) => $height}px;
  border-radius: 4px;
  background: #35312d;
`;

const POWERED_BY_LOGO = { width: 74, height: 12 };

const UNAVAILABLE_ERRORS = ['unavailable', 'noRoute', 'generic'];

export const PrivateSendSection: React.FC = () => {
  const {
    isPrivateSend,
    setIsPrivateSend,
    isPrivateSendSupported,
    privateEstimate,
    privateEstimateError,
    isEstimatingPrivateSend,
    privateDefaultUnit,
    isPreparingTxn,
    selectedAccount,
    setPrivateSendInfoMode,
  } = useSendDialog();

  const lang = useAppSelector(selectLanguage);
  const text = lang.strings.send.privateSend;

  const { currentCurrency } = useCurrency();
  const priceInfos = useAppSelector(state =>
    selectCurrentCurrencyPriceInfos(state, currentCurrency),
  );

  const getFiatValue = () => {
    if (!privateEstimate || !selectedAccount) return undefined;
    const price = priceInfos.find(p => p.assetId === selectedAccount.assetId);
    if (!price) return undefined;
    return formatDisplayPrice(
      new BigNumber(privateEstimate.expectedAmountOut).multipliedBy(
        price.latestPrice,
      ),
      currentCurrency,
    );
  };

  const showUnavailable =
    isPrivateSend &&
    !isEstimatingPrivateSend &&
    privateEstimateError !== undefined &&
    UNAVAILABLE_ERRORS.includes(privateEstimateError);
  const showSkeleton = isPrivateSend && isEstimatingPrivateSend;
  const showEstimate =
    isPrivateSend &&
    !isEstimatingPrivateSend &&
    privateEstimate !== undefined &&
    !privateEstimateError;

  const fiatValue = showEstimate ? getFiatValue() : undefined;

  return (
    <Container display="flex" direction="column" gap={8} width="full">
      <PrivateSendDropdown
        isPrivate={isPrivateSend}
        isPrivateSupported={isPrivateSendSupported}
        disabled={isPreparingTxn}
        onSelect={setIsPrivateSend}
        onInfoClick={() => setPrivateSendInfoMode('explainer')}
      />
      {(showSkeleton || (showEstimate && privateEstimate)) && (
        <EstimateCard>
          <Row $top>
            <Label>
              <LangDisplay text={text.estimate.recipientGets} />
            </Label>
            {showSkeleton || !privateEstimate ? (
              <ValueColumn>
                <Bar $width={88} $height={12} />
                <Bar $width={44} $height={9} />
              </ValueColumn>
            ) : (
              <ValueColumn>
                <Value>
                  {`~${formatAmount(
                    privateEstimate.expectedAmountOut,
                  )} ${privateDefaultUnit}`}
                </Value>
                {fiatValue && <Label>{fiatValue}</Label>}
              </ValueColumn>
            )}
          </Row>
          <Label>
            <LangDisplay text={text.estimate.floatingRate} />
          </Label>
          {(showSkeleton || privateEstimate?.durationMinutes !== undefined) && (
            <>
              <Divider />
              <Row>
                <Label>
                  <LangDisplay text={text.estimate.timeLabel} />
                </Label>
                {showSkeleton || !privateEstimate ? (
                  <Bar $width={94} $height={12} />
                ) : (
                  <Value>
                    <LangDisplay
                      text={fill(text.estimate.timeValue, {
                        minutes: String(privateEstimate.durationMinutes),
                      })}
                    />
                  </Value>
                )}
              </Row>
            </>
          )}
          <Divider />
          <Row>
            <PoweredBy>
              <LangDisplay text={text.estimate.poweredBy} />
            </PoweredBy>
            <HoudiniLogo {...POWERED_BY_LOGO} />
          </Row>
        </EstimateCard>
      )}
      {showUnavailable && (
        <EstimateCard>
          <Typography variant="span" $textAlign="left">
            <LangDisplay text={text.unavailableCard.title} />
          </Typography>
          <Typography variant="fineprint" color="muted" $textAlign="left">
            <LangDisplay text={text.unavailableCard.description} />
          </Typography>
          <Row>
            <Button
              variant="secondary"
              onClick={() => {
                const input = document.querySelector<HTMLInputElement>(
                  'input[name="amount"]',
                );
                input?.focus();
              }}
            >
              <LangDisplay text={text.unavailableCard.changeAmount} />
            </Button>
            <Button variant="primary" onClick={() => setIsPrivateSend(false)}>
              <LangDisplay text={text.unavailableCard.sendPublicly} />
            </Button>
          </Row>
        </EstimateCard>
      )}
    </Container>
  );
};
