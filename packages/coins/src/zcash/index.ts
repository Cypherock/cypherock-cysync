import coinList from './coins';

import { ICoinInfo, coinFamiliesMap } from '../types';

type ZcashFamily = typeof coinFamiliesMap.zcash;

export interface IZcashCoinInfo extends ICoinInfo {
  family: ZcashFamily;
  network: string;
  apiCoinType: string;
}

export const ZcashIdMap = {
  zcash: 'zcash',
} as const;

export type ZcashId = (typeof ZcashIdMap)[keyof typeof ZcashIdMap];

export const zcashCoinList: Record<string, IZcashCoinInfo> = coinList.reduce<
  Record<string, IZcashCoinInfo>
>(
  (list, coin) => ({
    ...list,
    [coin.id as ZcashId]: {
      family: coinFamiliesMap.zcash,
      id: coin.id,
      name: coin.name,
      abbr: coin.abbr,
      isTest: coin.isTest,
      isUnderDevelopment: coin.isUnderDevelopment,
      coinGeckoId: coin.coinGeckoId,
      coinIndex: coin.coinIndex,
      feesUnit: coin.feesUnit,
      network: coin.network,
      apiCoinType: coin.apiCoinType,
      units: coin.units,
      color: coin.color,
    },
  }),
  {},
);
