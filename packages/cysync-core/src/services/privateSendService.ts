import {
  IPrivateSendData,
  PrivateSendOrderStatus,
} from '@cypherock/db-interfaces';
import axios from 'axios';

import { config } from '../config';

export interface IPrivateSendEstimate {
  amountIn: string;
  expectedAmountOut: string;
  durationMinutes?: number;
  min?: number;
  max?: number;
  isFloatingRate: boolean;
}

export interface IPrivateSendOrder {
  id: string;
  exchangeAddress: string;
  exchangeAddressSignature: string;
  exchangeAddressAdditionalData?: string | number | null;
  amount: string;
  expectedAmountOut: string;
  validTill?: number;
  providerUrl?: string;
}

export const estimatePrivateSend = async (
  params: {
    currency: string;
    amount: string;
    senderAddress: string;
    recipientAddress: string;
  },
  signal?: AbortSignal,
) =>
  axios.post<{ success: boolean; data: IPrivateSendEstimate }>(
    `${config.API_CYPHEROCK}/private-send/estimate`,
    params,
    { signal },
  );

export const createPrivateSend = async (params: {
  currency: string;
  amount: string;
  senderAddress: string;
  recipientAddress: string;
  recipientAddressSignature: string;
  deviceSerial: string;
  index: number;
}) =>
  axios.post<IPrivateSendOrder & { success: boolean }>(
    `${config.API_CYPHEROCK}/private-send/create`,
    params,
  );

const SUPPORT_CHECK_TIMEOUT_MS = 8000;

export const checkPrivateSendSupport = async (params: { currency: string }) =>
  axios.post<{
    success: boolean;
    data: { supported: boolean; min?: number; max?: number };
  }>(`${config.API_CYPHEROCK}/private-send/supported`, params, {
    timeout: SUPPORT_CHECK_TIMEOUT_MS,
  });

export interface IPrivateSendStatus {
  status: PrivateSendOrderStatus;
  amountOut?: number | string;
  payoutHash?: string;
  payoutUrl?: string;
  refundHash?: string;
  actionRequired?: boolean;
  providerUrl?: string;
}

export const PRIVATE_SEND_FINAL_STATUSES: PrivateSendOrderStatus[] = [
  'finished',
  'expired',
  'failed',
  'refunded',
  'deleted',
  'unknown',
];

export const toHttpsUrl = (url?: string) =>
  typeof url === 'string' && /^https:\/\//i.test(url) ? url : undefined;

// Fields of the stored order that a status response updates
export const buildPrivateSendUpdate = (
  data: IPrivateSendStatus,
  previous: IPrivateSendData,
): Partial<IPrivateSendData> => ({
  status: data.status,
  amountOut:
    data.amountOut !== undefined ? String(data.amountOut) : previous.amountOut,
  payoutTxnHash: data.payoutHash ?? previous.payoutTxnHash,
  payoutUrl: toHttpsUrl(data.payoutUrl) ?? previous.payoutUrl,
  refundTxnHash: data.refundHash ?? previous.refundTxnHash,
  actionRequired: data.actionRequired,
});

export const getPrivateSendStatus = async (params: { houdiniId: string }) =>
  axios.post<{ success: boolean; data: IPrivateSendStatus }>(
    `${config.API_CYPHEROCK}/private-send/status`,
    params,
    { params: { isRefresh: true } },
  );

/** Server error body: { success: false, code, error } */
export const getPrivateSendErrorCode = (error: any): string | undefined =>
  error?.response?.data?.code;

/** Minimum amount (in the asset's unit) the server reported, if any */
export const getPrivateSendErrorMin = (error: any): number | undefined => {
  const min = Number(error?.response?.data?.min);
  return Number.isFinite(min) && min > 0 ? min : undefined;
};

/** Maximum amount (in the asset's unit) the server reported, if any */
export const getPrivateSendErrorMax = (error: any): number | undefined => {
  const max = Number(error?.response?.data?.max);
  return Number.isFinite(max) && max > 0 ? max : undefined;
};

/** Minimum amount (in USD) the server reported, if any */
export const getPrivateSendErrorMinUsd = (error: any): number | undefined => {
  const min = Number(error?.response?.data?.minUsd);
  return Number.isFinite(min) && min > 0 ? min : undefined;
};
