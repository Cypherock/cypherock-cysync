import {
  Button,
  CopyContainer,
  DialogBox,
  DialogBoxBody,
  DialogBoxFooter,
  GoldExternalLink,
  HoudiniLogo,
  Image,
  LangDisplay,
  ScrollableContainer,
  ShieldCheck,
  successIcon,
} from '@cypherock/cysync-ui';
import { IPrivateSendData } from '@cypherock/db-interfaces';
import React, { useEffect, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';

import {
  CrossIcon,
  GOLD,
  PrivateSendTimeline,
  RED,
  fill,
  formatAmount,
  getActiveStep,
  getView,
  shorten,
} from '~/components/PrivateSendTimeline';
import { ANALYTICS_EVENTS, analyticsService } from '~/services/analytics';
import {
  PRIVATE_SEND_FINAL_STATUSES,
  buildPrivateSendUpdate,
  getPrivateSendStatus,
} from '~/services/privateSendService';
import { selectLanguage, useAppSelector } from '~/store';
import { getDB } from '~/utils';
import logger from '~/utils/logger';

import { useSendDialog } from '../context';

const POLL_INTERVAL_MS = 10_000;

const pulse = keyframes`
  0% { transform: scale(0.9); opacity: 0.7; }
  100% { transform: scale(1.35); opacity: 0; }
`;

const Inner = styled.div`
  width: 100%;
  max-width: 418px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 24px 0;
  text-align: left;
`;

const Head = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  text-align: center;
`;

const ShieldRing = styled.div`
  position: relative;
  display: grid;
  place-items: center;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: #27221d;

  &::after {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 50%;
    border: 2px solid ${GOLD};
    opacity: 0;
    animation: ${pulse} 2s ease-out infinite;
  }
`;

const FailRing = styled.div`
  display: grid;
  place-items: center;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  border: 3px solid ${RED};
`;

const Title = styled.h1`
  margin: 6px 0 0;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 20px;
  line-height: 100%;
  color: #ffffff;
`;

const Subtitle = styled.p`
  margin: 0;
  font-family: Poppins, sans-serif;
  font-size: 13px;
  line-height: 18px;
  color: #8b8682;
`;

const Powered = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: Poppins, sans-serif;
  font-size: 11px;
  color: #8b8682;
`;

const EtaBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-family: Poppins, sans-serif;
  font-size: 12px;
  color: #8b8682;
`;

const EtaRow = styled.div`
  display: flex;
  justify-content: space-between;
`;

const Bar = styled.div`
  height: 4px;
  border-radius: 2px;
  background: #3c3937;
  overflow: hidden;
`;

const BarFill = styled.div<{ $percent: number }>`
  height: 100%;
  width: ${({ $percent }) => $percent}%;
  background: linear-gradient(90deg, #e9b873 0%, #fedd8f 37%, #b78d51 100%);
  transition: width 0.5s;
`;

const Note = styled.div`
  font-family: Poppins, sans-serif;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  color: #8b8682;
`;

const Meta = styled.div`
  font-family: Poppins, sans-serif;
  font-size: 13px;
  color: #8b8682;

  b {
    font-weight: 500;
    color: #ffffff;
  }
`;

const Label = styled.div`
  margin-bottom: 8px;
  font-family: Poppins, sans-serif;
  font-size: 13px;
  color: #8b8682;
`;

const LinkRow = styled.div`
  display: flex;
  gap: 24px;
  margin-top: 12px;
`;

const ExtLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: Poppins, sans-serif;
  font-size: 13px;
  text-decoration: none;
  color: ${GOLD};
`;

const Warning = styled.div`
  padding: 12px 16px;
  border-radius: 8px;
  border: 1px solid #3c3937;
  background: #27221d;
  font-family: Poppins, sans-serif;
  font-size: 12px;
  line-height: 18px;
  color: #d6cec6;
`;

const RefundBox = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 16px;
  border-radius: 8px;
  border: 1px solid #3c3937;
  background: #27221d;
  font-family: Poppins, sans-serif;
  font-size: 13px;
  color: #ffffff;

  span {
    color: #8b8682;
  }
`;

export const PrivateSendFinalMessage: React.FC = () => {
  const {
    storedTransaction,
    transactionLink,
    onClose,
    privateEstimate,
    privateDefaultUnit,
  } = useSendDialog();
  const lang = useAppSelector(selectLanguage);
  const text = lang.strings.send.privateSend.confirmation;

  const [order, setOrder] = useState<IPrivateSendData | undefined>();
  const [finishedAt, setFinishedAt] = useState<number | undefined>();
  const orderRef = useRef<IPrivateSendData | undefined>();

  const updateOrder = (next: IPrivateSendData) => {
    orderRef.current = next;
    setOrder(next);
  };

  // Load the stored order (written right before this screen opens)
  useEffect(() => {
    const load = async () => {
      if (!storedTransaction?.__id) return;
      const txn = await getDB().transaction.getOne({
        __id: storedTransaction.__id,
      });
      if (txn?.privateSendData) updateOrder(txn.privateSendData);
    };
    load().catch(error => logger.error(error));
  }, []);

  // Poll the order until it reaches a final status or the screen closes
  const houdiniId = order?.houdiniId;
  useEffect(() => {
    if (!houdiniId || !storedTransaction?.__id) return undefined;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      const { current } = orderRef;
      if (!current || PRIVATE_SEND_FINAL_STATUSES.includes(current.status))
        return;

      try {
        const { data } = await getPrivateSendStatus({ houdiniId });
        if (cancelled) return;

        if (data.success) {
          const next: IPrivateSendData = {
            ...current,
            ...buildPrivateSendUpdate(data.data, current),
            updatedAt: Date.now(),
          };
          updateOrder(next);
          if (next.status === 'finished') setFinishedAt(Date.now());
          await getDB().transaction.update(
            { __id: storedTransaction.__id },
            { privateSendData: next },
          );
        }
      } catch (error) {
        logger.warn('Private send: status check failed');
      }

      if (!cancelled) timer = setTimeout(poll, POLL_INTERVAL_MS);
    };

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [houdiniId]);

  const status = order?.status ?? 'waiting';
  const view = getView(status);
  const address = shorten(order?.finalRecipient ?? '');
  const unit = privateDefaultUnit;
  const sentHash = storedTransaction?.hash ?? '';

  const renderSteps = () => (
    <PrivateSendTimeline
      status={status}
      address={address}
      text={text}
      sentHash={sentHash}
      sentLink={transactionLink}
      payoutHash={order?.payoutTxnHash}
      payoutLink={order?.payoutUrl}
    />
  );

  const renderHeader = () => {
    const receivedAmount = formatAmount(
      order?.amountOut ?? order?.expectedAmountOut ?? '0',
    );
    const sentAmount = formatAmount(order?.sentAmount ?? '0');

    let icon: React.ReactNode = (
      <ShieldRing>
        <ShieldCheck width={32} height={32} />
      </ShieldRing>
    );
    let title = text.titleInProgress;
    let subtitle = fill(text.subtitleInProgress, {
      amount: sentAmount,
      unit,
      address,
    });

    if (view === 'delivered') {
      icon = <Image src={successIcon} alt="Success" $width={68} $height={68} />;
      title = text.titleDelivered;
      subtitle = fill(text.subtitleDelivered, {
        amount: receivedAmount,
        unit,
        address,
      });
    } else if (view === 'refunded' || view === 'failed') {
      icon = (
        <FailRing>
          <CrossIcon size={34} />
        </FailRing>
      );
      title = view === 'refunded' ? text.titleRefunded : text.titleFailed;
      subtitle =
        view === 'refunded' ? text.subtitleRefunded : text.subtitleFailed;
    }

    return (
      <Head>
        {icon}
        <Title>
          <LangDisplay text={title} />
        </Title>
        <Subtitle>
          <LangDisplay text={subtitle} />
        </Subtitle>
        <Powered>
          <LangDisplay
            text={lang.strings.send.privateSend.estimate.poweredBy}
          />
          <HoudiniLogo width={74} height={12} />
        </Powered>
      </Head>
    );
  };

  const renderProgressInfo = () => {
    const total = privateEstimate?.durationMinutes;
    const elapsedMinutes = order ? (Date.now() - order.createdAt) / 60_000 : 0;
    const remaining =
      total !== undefined
        ? Math.max(1, Math.ceil(total - elapsedMinutes))
        : undefined;
    const percents = [8, 30, 65, 92];
    const percent = percents[getActiveStep(status)];

    return (
      <EtaBlock>
        {remaining !== undefined && (
          <EtaRow>
            <span>
              <LangDisplay
                text={
                  remaining === 1
                    ? text.remainingOne
                    : fill(text.remainingMany, { minutes: String(remaining) })
                }
              />
            </span>
            <span>
              <LangDisplay text={text.estimated} />
            </span>
          </EtaRow>
        )}
        <Bar>
          <BarFill $percent={percent} />
        </Bar>
        <Note>
          <LangDisplay text={text.closeNote} />
        </Note>
      </EtaBlock>
    );
  };

  // Shown only when we watched it finish live; a late sync can't know the time
  const renderDeliveredMeta = () => {
    if (!finishedAt || !order) return undefined;
    const minutes = Math.max(
      1,
      Math.round((finishedAt - order.createdAt) / 60_000),
    );
    const time = new Date(finishedAt).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    const took =
      minutes === 1
        ? text.tookOne
        : fill(text.tookMany, { minutes: String(minutes) });
    return (
      <Meta>
        <LangDisplay text={text.deliveredLabel} /> <b>{`${time} · ${took}`}</b>
      </Meta>
    );
  };

  return (
    <DialogBox width={517} $maxHeight="full">
      <ScrollableContainer $maxHeight={{ def: '70vh', lg: '75vh' }}>
        <DialogBoxBody p={0} px={4} pt={3}>
          <Inner>
            {renderHeader()}
            {renderSteps()}
            {view === 'progress' && renderProgressInfo()}
            {view === 'delivered' && renderDeliveredMeta()}
            {view === 'refunded' && order && (
              <RefundBox>
                <div>
                  <LangDisplay text={text.refundedLabel} />
                  <br />
                  <span>
                    <LangDisplay
                      text={fill(text.refundedAmount, {
                        amount: formatAmount(order.sentAmount),
                        unit,
                      })}
                    />
                  </span>
                </div>
                {order.refundTxnHash && (
                  <code>{shorten(order.refundTxnHash)}</code>
                )}
              </RefundBox>
            )}
            {order?.actionRequired && view === 'progress' && (
              <Warning>
                <LangDisplay text={text.actionRequired} />
              </Warning>
            )}
            {order && (
              <div>
                <Label>
                  <LangDisplay text={text.houdiniId} />
                </Label>
                <CopyContainer
                  link={order.houdiniId}
                  copyValue={order.houdiniId}
                  variant="gold"
                />
                {order.providerUrl && (
                  <LinkRow>
                    <ExtLink
                      href={order.providerUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <LangDisplay text={text.viewOnHoudini} />
                      <GoldExternalLink height={12} width={12} />
                    </ExtLink>
                  </LinkRow>
                )}
              </div>
            )}
          </Inner>
        </DialogBoxBody>
      </ScrollableContainer>
      <DialogBoxFooter>
        <Button
          variant="primary"
          onClick={() => {
            analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_SUCCEEDED, {
              action: 'completed',
            });
            onClose();
          }}
        >
          <LangDisplay text={lang.strings.buttons.done} />
        </Button>
      </DialogBoxFooter>
    </DialogBox>
  );
};
