import { CardanoNetwork } from '@cypherock/coins';
import { makePostRequest } from '@cypherock/cysync-utils';

import { ICardanoBalanceResponse, ICardanoUtxoResponse } from './types';

import { config } from '../../config';

const baseURL = `${config.API_CYPHEROCK}/cardano/wallet`;

export const getBalance = async (
  address: string,
  network: CardanoNetwork,
): Promise<ICardanoBalanceResponse> => {
  const response = await makePostRequest(`${baseURL}/balance`, {
    address,
    network,
  });

  const { balance, spendableBalance } = response.data ?? {};
  if (typeof balance !== 'string' || typeof spendableBalance !== 'string') {
    throw new Error('Invalid cardano balance returned from server');
  }

  return response.data;
};

export const getUtxos = async (
  address: string,
  network: CardanoNetwork,
): Promise<ICardanoUtxoResponse> => {
  const response = await makePostRequest(`${baseURL}/utxos`, {
    address,
    network,
  });

  if (!Array.isArray(response.data?.utxos)) {
    throw new Error('Invalid cardano utxos returned from server');
  }

  return response.data;
};
