import { GoldExternalLink, LangDisplay } from '@cypherock/cysync-ui';
import { BigNumber } from '@cypherock/cysync-utils';
import { IPrivateSendData } from '@cypherock/db-interfaces';
import React from 'react';
import styled, { css, keyframes } from 'styled-components';

import { ILangState } from '~/store/lang';

export const GREEN = '#5fbf3f';
export const RED = '#e5484d';
export const GOLD = '#e9b873';

export type PrivateSendView = 'progress' | 'delivered' | 'refunded' | 'failed';
export type PrivateSendStepKind = 'done' | 'active' | 'pending' | 'fail';
type StepKind = PrivateSendStepKind;

export type PrivateSendConfirmationText =
  ILangState['strings']['send']['privateSend']['confirmation'];

const blink = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
`;

const Steps = styled.div`
  display: flex;
  flex-direction: column;
`;

const StepRow = styled.div`
  display: flex;
  gap: 16px;
`;

const Rail = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
`;

const Dot = styled.div<{ $kind: StepKind }>`
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid
    ${({ $kind }) => {
      if ($kind === 'done') return GREEN;
      if ($kind === 'fail') return RED;
      if ($kind === 'active') return GOLD;
      return '#3c3937';
    }};

  ${({ $kind }) =>
    $kind === 'active' &&
    css`
      &::after {
        content: '';
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: ${GOLD};
        animation: ${blink} 1.4s ease-in-out infinite;
      }
    `}
`;

const Line = styled.div<{ $done: boolean }>`
  flex: 1;
  width: 2px;
  min-height: 18px;
  margin: 3px 0;
  background: ${({ $done }) => ($done ? GREEN : '#3c3937')};
`;

const StepText = styled.div<{ $last: boolean }>`
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  column-gap: 16px;
  row-gap: 4px;
  text-align: left;
  padding-bottom: ${({ $last }) => ($last ? 0 : '12px')};
`;

const StepTitle = styled.div<{ $pending: boolean }>`
  margin-top: 5px;
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 14px;
  line-height: 100%;
  color: ${({ $pending }) => ($pending ? '#8b8682' : '#ffffff')};
`;

const StepDesc = styled.div`
  margin-top: 6px;
  font-family: Poppins, sans-serif;
  font-size: 12px;
  line-height: 18px;
  color: #8b8682;
`;

const HashLine = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
  font-family: Poppins, sans-serif;
  font-size: 12px;
  color: #8b8682;

  code {
    font-family: ui-monospace, Menlo, monospace;
    color: #d6cec6;
  }

  a {
    display: inline-flex;
  }
`;

export const CheckIcon: React.FC = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke={GREEN}
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export const CrossIcon: React.FC<{ size?: number }> = ({ size = 13 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={RED}
    strokeWidth="3"
    strokeLinecap="round"
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

CrossIcon.defaultProps = {
  size: 13,
};

export const fill = (template: string, vars: Record<string, string>) =>
  Object.entries(vars).reduce(
    (acc, [key, value]) => acc.replace(`\${${key}}`, value),
    template,
  );

export const shorten = (value: string) =>
  value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value;

export const formatAmount = (value: string) =>
  new BigNumber(new BigNumber(value).toPrecision(5)).toFixed();

export const getView = (
  status: IPrivateSendData['status'],
): PrivateSendView => {
  if (status === 'finished') return 'delivered';
  if (status === 'refunded') return 'refunded';
  if (['failed', 'expired', 'deleted', 'unknown'].includes(status))
    return 'failed';
  return 'progress';
};

// Which timeline row is active while the order is still in progress
export const getActiveStep = (status: IPrivateSendData['status']) =>
  status === 'exchanging' || status === 'anonymizing' ? 2 : 1;

export const getStepKinds = (
  status: IPrivateSendData['status'],
): PrivateSendStepKind[] => {
  const view = getView(status);
  if (view === 'delivered') return ['done', 'done', 'done', 'done'];
  if (view === 'refunded') return ['done', 'done', 'fail', 'pending'];
  if (view === 'failed') return ['done', 'fail', 'pending', 'pending'];
  const active = getActiveStep(status);
  return [0, 1, 2, 3].map(i => {
    if (i < active) return 'done';
    return i === active ? 'active' : 'pending';
  }) as PrivateSendStepKind[];
};

export interface PrivateSendTimelineProps {
  status: IPrivateSendData['status'];
  /** Final recipient, already shortened */
  address: string;
  text: PrivateSendConfirmationText;
  sentHash?: string;
  sentLink?: string;
  payoutHash?: string;
  payoutLink?: string;
}

export const PrivateSendTimeline: React.FC<PrivateSendTimelineProps> = ({
  status,
  address,
  text,
  sentHash,
  sentLink,
  payoutHash,
  payoutLink,
}) => {
  const view = getView(status);
  const kinds = getStepKinds(status);

  const stepTitles = [
    text.stepSent,
    text.stepReceived,
    text.stepRouting,
    text.stepDelivered,
  ];

  const getStepDescription = (index: number, kind: StepKind) => {
    if (kind === 'fail') return text.stepFailed;
    if (kind === 'pending') return '';
    const done = kind === 'done';
    if (index === 0)
      return done && view !== 'progress' ? text.sentDone : text.sentActive;
    if (index === 1) return done ? text.receivedDone : text.receivedActive;
    if (index === 2) return done ? text.routingDone : text.routingActive;
    return fill(done ? text.deliveredDone : text.deliveredActive, { address });
  };

  const renderHash = (label: string, hash: string, link?: string) => (
    <HashLine>
      <span>{label}</span>
      <code>{shorten(hash)}</code>
      {link && (
        <a href={link} target="_blank" rel="noreferrer">
          <GoldExternalLink height={12} width={12} />
        </a>
      )}
    </HashLine>
  );

  return (
    <Steps>
      {kinds.map((kind, index) => {
        const last = index === kinds.length - 1;
        const description = getStepDescription(index, kind);
        return (
          <StepRow key={stepTitles[index]}>
            <Rail>
              <Dot $kind={kind}>
                {kind === 'done' && <CheckIcon />}
                {kind === 'fail' && <CrossIcon />}
              </Dot>
              {!last && <Line $done={kind === 'done'} />}
            </Rail>
            <StepText $last={last}>
              <div>
                <StepTitle $pending={kind === 'pending'}>
                  <LangDisplay text={stepTitles[index]} />
                </StepTitle>
                {description && (
                  <StepDesc>
                    <LangDisplay text={description} />
                  </StepDesc>
                )}
              </div>
              {index === 0 &&
                sentHash &&
                renderHash(text.txLabel, sentHash, sentLink)}
              {index === 3 &&
                kind === 'done' &&
                payoutHash &&
                renderHash(text.payoutLabel, payoutHash, payoutLink)}
            </StepText>
          </StepRow>
        );
      })}
    </Steps>
  );
};

PrivateSendTimeline.defaultProps = {
  sentHash: undefined,
  sentLink: undefined,
  payoutHash: undefined,
  payoutLink: undefined,
};
