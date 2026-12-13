import { CardanoNetwork } from '@cypherock/coins';
import { makePostRequest } from '@cypherock/cysync-utils';

import {
  ICardanoBroadcastResponse,
  ICardanoHistoryResponse,
  ICardanoProtocolParams,
  ICardanoTip,
} from './types';

import { config } from '../../config';

const transactionURL = `${config.API_CYPHEROCK}/cardano/transaction`;
const chainURL = `${config.API_CYPHEROCK}/cardano/chain`;

export const getTransactions = async (params: {
  address: string;
  network: CardanoNetwork;
  limit?: number;
  page?: number;
}): Promise<ICardanoHistoryResponse> => {
  const { address, network, limit = 50, page = 1 } = params;
  const response = await makePostRequest(`${transactionURL}/history`, {
    address,
    network,
    limit,
    page,
  });

  if (!Array.isArray(response.data?.transactions)) {
    throw new Error('Invalid cardano transaction history returned from server');
  }

  return response.data;
};

export const getProtocolParams = async (
  network: CardanoNetwork,
): Promise<ICardanoProtocolParams> => {
  const response = await makePostRequest(`${transactionURL}/params`, {
    network,
  });

  const { minFeeA, minFeeB, coinsPerUtxoByte } = response.data ?? {};
  if (!minFeeA || !minFeeB || !coinsPerUtxoByte) {
    throw new Error('Invalid cardano protocol parameters returned from server');
  }

  return response.data;
};

export const getTip = async (network: CardanoNetwork): Promise<ICardanoTip> => {
  const response = await makePostRequest(`${chainURL}/tip`, { network });

  if (typeof response.data?.slot !== 'number') {
    throw new Error('Invalid cardano chain tip returned from server');
  }

  return response.data;
};

export const broadcastTransaction = async (
  transaction: string,
  network: CardanoNetwork,
): Promise<ICardanoBroadcastResponse> => {
  let response;
  try {
    response = await makePostRequest(`${transactionURL}/broadcast`, {
      transaction,
      network,
    });
  } catch (error: any) {
    // surface the ledger's rejection reason instead of a bare HTTP status
    throw new Error(error?.response?.data?.cysyncError ?? error?.message);
  }

  if (typeof response.data?.hash !== 'string' || !response.data.hash) {
    throw new Error(
      response.data?.cysyncError ?? 'Invalid broadcast response from server',
    );
  }

  return response.data;
};
