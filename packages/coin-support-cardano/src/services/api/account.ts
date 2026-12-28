import { CardanoNetwork } from '@cypherock/coins';
import { makePostRequest } from '@cypherock/cysync-utils';

import {
  ICardanoAccountAddressesResponse,
  ICardanoAccountHistoryResponse,
  ICardanoAccountUtxoResponse,
} from './types';

import { config } from '../../config';

const baseURL = `${config.API_CYPHEROCK}/cardano/account`;

export const getAccountAddresses = async (
  stakeAddress: string,
  network: CardanoNetwork,
): Promise<ICardanoAccountAddressesResponse> => {
  const response = await makePostRequest(`${baseURL}/addresses`, {
    stakeAddress,
    network,
  });

  if (!Array.isArray(response.data?.addresses)) {
    throw new Error('Invalid cardano account addresses returned from server');
  }

  return response.data;
};

export const getAccountUtxos = async (
  stakeAddress: string,
  network: CardanoNetwork,
): Promise<ICardanoAccountUtxoResponse> => {
  const response = await makePostRequest(`${baseURL}/utxos`, {
    stakeAddress,
    network,
  });

  if (!Array.isArray(response.data?.utxos)) {
    throw new Error('Invalid cardano account utxos returned from server');
  }

  return response.data;
};

export const getAccountTransactions = async (params: {
  stakeAddress: string;
  network: CardanoNetwork;
  limit?: number;
  page?: number;
}): Promise<ICardanoAccountHistoryResponse> => {
  const { stakeAddress, network, limit = 50, page = 1 } = params;
  const response = await makePostRequest(`${baseURL}/history`, {
    stakeAddress,
    network,
    limit,
    page,
  });

  if (!Array.isArray(response.data?.transactions)) {
    throw new Error('Invalid cardano account history returned from server');
  }

  return response.data;
};
