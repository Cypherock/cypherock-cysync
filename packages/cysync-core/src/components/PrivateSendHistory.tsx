import { HistoryNameBoxBadge, SvgProps } from '@cypherock/cysync-ui';
import {
  ITransaction,
  PrivateSendOrderStatus,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';
import React from 'react';

import { ILangState } from '~/store/lang';

export const PRIVATE_SEND_COLORS = {
  progress: '#e9b873',
  delivered: '#5fbf3f',
  refunded: '#6aa9ff',
  failed: '#e5484d',
  unavailable: '#8b8682',
};

export const PrivateSendShieldIcon: React.FC<SvgProps> = ({
  fill,
  width,
  height,
}) => (
  <svg
    width={width ?? 24}
    height={height ?? 24}
    viewBox="0 0 24 24"
    fill="none"
    stroke={fill ?? PRIVATE_SEND_COLORS.progress}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
    <path d="M8.5 12l2.5 2.5 4.5-5" />
  </svg>
);

export const getPrivateSendBadge = (
  status: PrivateSendOrderStatus,
  strings: ILangState['strings'],
): HistoryNameBoxBadge => {
  const text = strings.history.privateSendStatus;

  switch (status) {
    case 'finished':
      return {
        text: text.delivered,
        color: PRIVATE_SEND_COLORS.delivered,
        indicator: 'check',
      };
    case 'refunded':
      return { text: text.refunded, color: PRIVATE_SEND_COLORS.refunded };
    case 'failed':
    case 'expired':
    case 'deleted':
      return { text: text.failed, color: PRIVATE_SEND_COLORS.failed };
    case 'unknown':
      return {
        text: text.unavailable,
        color: PRIVATE_SEND_COLORS.unavailable,
      };
    default:
      return {
        text: text.inProgress,
        color: PRIVATE_SEND_COLORS.progress,
        indicator: 'dot',
      };
  }
};

export const isPrivateSendTransaction = (transaction: ITransaction) =>
  transaction.isPrivateSend === true &&
  transaction.type === TransactionTypeMap.send &&
  transaction.privateSendData !== undefined;
