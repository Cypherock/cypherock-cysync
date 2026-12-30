import { zcashCoinList } from '@cypherock/coins';
import axios from 'axios';

import { IUtxo } from './types';

import { config } from '../../config';

const baseURL = `${config.API_CYPHEROCK}/v2`;

export const getUtxos = async (params: {
  xpub: string;
  coinId: string;
}): Promise<IUtxo[]> => {
  const coin = zcashCoinList[params.coinId];

  const url = `${baseURL}/utxo`;
  const response = await axios.post(url, {
    xpub: params.xpub,
    coinType: coin.apiCoinType,
  });

  return response.data;
};
