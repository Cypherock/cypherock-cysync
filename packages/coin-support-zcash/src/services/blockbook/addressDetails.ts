import { zcashCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';
import { IAccount } from '@cypherock/db-interfaces';
import axios from 'axios';

import { IDerivedAddresses, IXpubDetails } from './types';

import { config } from '../../config';

const baseURL = `${config.API_CYPHEROCK}/v2`;

export const getXpubDetails = async (params: {
  xpub: string;
  coinId: string;
  page: number;
  limit?: number;
  from?: number;
  to?: string;
}): Promise<IXpubDetails> => {
  const coin = zcashCoinList[params.coinId];

  const url = `${baseURL}/transaction`;
  const response = await axios.post(url, {
    xpub: params.xpub,
    coinType: coin.apiCoinType,
    page: params.page,
    limit: params.limit,
    from: params.from,
    to: params.to,
  });

  return response.data;
};

export const getDerivedAddresses = async (params: {
  xpub: string;
  coinId: string;
}): Promise<IDerivedAddresses> => {
  const coin = zcashCoinList[params.coinId];

  const url = `${baseURL}/derived-addresses`;
  const response = await axios.post(url, {
    xpub: params.xpub,
    coinType: coin.apiCoinType,
  });

  return response.data;
};

export const getFirstUnusedAddress = async (
  account: IAccount,
  type: 'internal' | 'external',
) => {
  const result = await getDerivedAddresses({
    xpub: account.xpubOrAddress,
    coinId: account.assetId,
  });

  const unusedAddressInfo = result.tokens.filter(tokenItem => {
    const isUnused = tokenItem.transfers === 0;

    const isInternalAddress = tokenItem.path.split('/')[4] === '1';
    if (type === 'internal') return isUnused && isInternalAddress;

    const isExternalAddress = tokenItem.path.split('/')[4] === '0';
    return isUnused && isExternalAddress;
  });

  assert(unusedAddressInfo.length > 0, new Error('No unused addresses found'));

  const firstUnusedAddressInfo = unusedAddressInfo[0];

  return {
    address: firstUnusedAddressInfo.name,
    derivationPath: firstUnusedAddressInfo.path,
  };
};
