import { formatDisplayPrice } from '@cypherock/coin-support-utils';
import {
  BlurOverlay,
  Clipboard,
  CloseButton,
  DialogBox,
  DialogBoxBody,
  DialogBoxHeader,
  Flex,
  GoldExternalLink,
  HistoryBadge,
  HoudiniLogo,
  ScrollableContainer,
  ShieldCheck,
  Tag,
} from '@cypherock/cysync-ui';
import { BigNumber } from '@cypherock/cysync-utils';
import { IPriceInfo } from '@cypherock/db-interfaces';
import React, { FC } from 'react';
import styled from 'styled-components';

import {
  PrivateSendTimeline,
  fill,
  formatAmount,
  getPrivateSendBadge,
  getView,
  shorten,
} from '~/components';
import { TransactionRowData } from '~/hooks';
import { openSnackBar, useAppDispatch } from '~/store';
import { ILangState } from '~/store/lang';

export interface IPrivateSendHistoryDialogProps {
  displayTransaction: TransactionRowData;
  lang: ILangState;
  priceInfos: IPriceInfo[];
  currency: string;
  isDiscreetMode: boolean;
  onClose: () => void;
}

const Content = styled.div`
  width: 100%;
  padding: 0 30px 28px;
`;

const Head = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  margin-bottom: 28px;
  text-align: center;
`;

const Amount = styled.div`
  margin-top: 8px;
  font-family: Poppins, sans-serif;
  font-size: 20px;
  color: #ffffff;
`;

const Muted = styled.div`
  font-family: Poppins, sans-serif;
  font-size: 13px;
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

const Row = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 0;
  border-top: 1px solid #2c2824;
  font-family: Poppins, sans-serif;
  font-size: 14px;
  color: #ffffff;
`;

const RowLabel = styled.span`
  flex-shrink: 0;
  color: #8b8682;
`;

const RowValue = styled.div<{ $blur?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  text-align: right;
  word-break: break-all;
  ${({ $blur }) => $blur && 'filter: blur(4px);'}
`;

const SubValue = styled.span`
  margin-top: 3px;
  font-size: 12px;
  color: #8b8682;
`;

const Inline = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;

  code {
    font-family: ui-monospace, Menlo, monospace;
    font-size: 13px;
  }

  a {
    display: inline-flex;
  }
`;

const GoldLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #e9b873;
  text-decoration: none;
`;

const Note = styled.div<{ $error?: boolean }>`
  margin-top: 16px;
  padding: 12px 16px;
  border-radius: 8px;
  font-family: Poppins, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: ${({ $error }) => ($error ? '#f0b4b6' : '#d6cec6')};
  background: ${({ $error }) => ($error ? '#2a1213' : '#27221d')};
  border: 1px solid ${({ $error }) => ($error ? '#6b2427' : '#3c3937')};
`;

const Timeline = styled.div`
  padding-top: 4px;
`;

const HistoryRow: FC<{
  label: string;
  sub?: string;
  blur?: boolean;
  children: React.ReactNode;
}> = ({ label, sub, blur, children }) => (
  <Row>
    <RowLabel>{label}</RowLabel>
    <RowValue $blur={blur}>
      {children}
      {sub && <SubValue>{sub}</SubValue>}
    </RowValue>
  </Row>
);

HistoryRow.defaultProps = { sub: undefined, blur: false };

const HashRow: FC<{
  label: string;
  value: string;
  display?: string;
  blur?: boolean;
  link?: string;
  onCopy: () => void;
}> = ({ label, value, display, blur, link, onCopy }) => (
  <HistoryRow label={label} blur={blur}>
    <Inline>
      <code>{display ?? shorten(value)}</code>
      <Clipboard variant="gold" content={value} size="sm" onCopy={onCopy} />
      {link && (
        <a href={link} target="_blank" rel="noreferrer">
          <GoldExternalLink width={14} height={14} />
        </a>
      )}
    </Inline>
  </HistoryRow>
);

HashRow.defaultProps = { display: undefined, blur: false, link: undefined };

const getRecipientSummary = ({
  isDelivered,
  isInProgress,
  receivedAmount,
  unit,
  recipientValue,
  text,
}: {
  isDelivered: boolean;
  isInProgress: boolean;
  receivedAmount: string;
  unit: string;
  recipientValue: string | undefined;
  text: { notDelivered: string; estimateUntilDelivered: string };
}) => {
  if (!isDelivered && !isInProgress)
    return {
      recipientGot: '—',
      recipientSub: text.notDelivered as string | undefined,
    };

  const shown = formatAmount(receivedAmount);
  if (isDelivered)
    return { recipientGot: `${shown} ${unit}`, recipientSub: recipientValue };

  return {
    recipientGot: `~${shown} ${unit}`,
    recipientSub: [recipientValue, text.estimateUntilDelivered]
      .filter(Boolean)
      .join(' · ') as string | undefined,
  };
};

const StatusNotes: FC<{
  status: string;
  view: string;
  actionRequired?: boolean;
  text: {
    refundedNote: string;
    failedNote: string;
    unavailableNote: string;
  };
  actionRequiredText: string;
}> = ({ status, view, actionRequired, text, actionRequiredText }) => {
  const isUnavailable = status === 'unknown';
  return (
    <>
      {status === 'refunded' && <Note>{text.refundedNote}</Note>}
      {view === 'failed' && !isUnavailable && (
        <Note $error>{text.failedNote}</Note>
      )}
      {actionRequired && <Note $error>{actionRequiredText}</Note>}
      {isUnavailable && <Note>{text.unavailableNote}</Note>}
    </>
  );
};

StatusNotes.defaultProps = { actionRequired: false };

export const PrivateSendHistoryDialog: FC<IPrivateSendHistoryDialogProps> = ({
  displayTransaction,
  lang,
  priceInfos,
  currency,
  isDiscreetMode,
  onClose,
}) => {
  const dispatch = useAppDispatch();
  const { txn } = displayTransaction;
  const order = txn.privateSendData;
  const text = lang.strings.history.privateSendDialog;
  const { confirmation } = lang.strings.send.privateSend;

  if (!order) return null;

  const onCopy = () =>
    dispatch(
      openSnackBar({
        icon: 'check',
        text: lang.strings.snackbar.copiedToClipboard,
      }),
    );

  const { status } = order;
  const view = getView(status);
  const badge = getPrivateSendBadge(status, lang.strings);
  const isUnavailable = status === 'unknown';
  const isDelivered = status === 'finished';
  const isInProgress = view === 'progress';
  const unit = displayTransaction.displayAmountUnit;

  const assetPrice = priceInfos.find(
    p =>
      p.assetId === txn.assetId &&
      p.currency.toLowerCase() === currency.toLowerCase(),
  );

  const getRecipientValue = (amount: string) => {
    if (isDiscreetMode) return '****';
    if (!assetPrice) return undefined;
    return formatDisplayPrice(
      new BigNumber(amount).multipliedBy(assetPrice.latestPrice),
      currency,
    );
  };

  const receivedAmount = isDelivered
    ? order.amountOut ?? order.expectedAmountOut
    : order.expectedAmountOut;
  const recipientValue = getRecipientValue(receivedAmount);

  const { recipientGot, recipientSub } = getRecipientSummary({
    isDelivered,
    isInProgress,
    receivedAmount,
    unit,
    recipientValue,
    text,
  });

  return (
    <BlurOverlay>
      <DialogBox width={640} onClose={onClose}>
        <DialogBoxHeader height={56} width={640}>
          <Flex width="full" justify="flex-end">
            <CloseButton onClick={onClose} />
          </Flex>
        </DialogBoxHeader>
        <DialogBoxBody
          align="center"
          direction="column"
          height="full"
          pr={0}
          pb={0}
        >
          <ScrollableContainer $maxHeight="calc(100vh - 160px)">
            <Content>
              <Head>
                <ShieldCheck width={44} height={44} />
                <Amount>{displayTransaction.displayAmount}</Amount>
                <Muted>
                  {fill(text.subtitle, {
                    dateTime: displayTransaction.dateTime,
                  })}
                </Muted>
                <Powered>
                  <span>{text.poweredBy}</span>
                  <HoudiniLogo width={74} height={12} />
                </Powered>
              </Head>

              <HistoryRow label={text.from}>
                <Inline>
                  <span>
                    {displayTransaction.walletName} /{' '}
                    {displayTransaction.accountName}
                  </span>
                  {displayTransaction.accountTag && (
                    <Tag>{displayTransaction.accountTag}</Tag>
                  )}
                </Inline>
              </HistoryRow>
              <HistoryRow label={text.to} blur={isDiscreetMode}>
                {order.finalRecipient}
              </HistoryRow>
              <HistoryRow
                label={text.youSent}
                sub={displayTransaction.displayValue}
              >
                {displayTransaction.displayAmount}
              </HistoryRow>
              <HistoryRow label={text.recipientGot} sub={recipientSub}>
                {recipientGot}
              </HistoryRow>
              <HistoryRow
                label={text.networkFee}
                sub={displayTransaction.displayFeeValue}
              >
                {displayTransaction.displayFee}
              </HistoryRow>
              <HashRow
                label={text.depositTx}
                value={displayTransaction.hash}
                blur={isDiscreetMode}
                link={displayTransaction.explorerLink}
                onCopy={onCopy}
              />
              {isDelivered && order.payoutTxnHash && (
                <HashRow
                  label={text.payoutTx}
                  value={order.payoutTxnHash}
                  blur={isDiscreetMode}
                  link={order.payoutUrl}
                  onCopy={onCopy}
                />
              )}
              {status === 'refunded' && order.refundTxnHash && (
                <HashRow
                  label={text.refundTx}
                  value={order.refundTxnHash}
                  blur={isDiscreetMode}
                  onCopy={onCopy}
                />
              )}
              <HashRow
                label={text.houdiniOrderId}
                value={order.houdiniId}
                display={order.houdiniId}
                onCopy={onCopy}
              />
              {order.providerUrl && (
                <HistoryRow label={text.houdiniOrder}>
                  <GoldLink
                    href={order.providerUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {text.viewOnHoudini}
                    <GoldExternalLink width={14} height={14} />
                  </GoldLink>
                </HistoryRow>
              )}
              <Row>
                <RowLabel>{text.status}</RowLabel>
                <HistoryBadge badge={badge} />
              </Row>

              {!isUnavailable && (
                <Timeline>
                  <PrivateSendTimeline
                    status={status}
                    address={shorten(order.finalRecipient)}
                    text={confirmation}
                    sentHash={displayTransaction.hash}
                    sentLink={displayTransaction.explorerLink}
                    payoutHash={order.payoutTxnHash}
                    payoutLink={order.payoutUrl}
                  />
                </Timeline>
              )}

              <StatusNotes
                status={status}
                view={view}
                actionRequired={order.actionRequired}
                text={text}
                actionRequiredText={confirmation.actionRequired}
              />
            </Content>
          </ScrollableContainer>
        </DialogBoxBody>
      </DialogBox>
    </BlurOverlay>
  );
};
