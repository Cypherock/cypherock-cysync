import coinList from './coins';

import { ICoinInfo, coinFamiliesMap } from '../types';

type CardanoFamily = typeof coinFamiliesMap.cardano;

export type CardanoNetwork = 'mainnet' | 'testnet';

export interface ICardanoCoinInfo extends ICoinInfo {
  family: CardanoFamily;
  network: CardanoNetwork;
}

export const CardanoIdMap = {
  cardanoTestnet: 'cardano-testnet',
} as const;

export type CardanoId = (typeof CardanoIdMap)[keyof typeof CardanoIdMap];

export const cardanoCoinList: Record<string, ICardanoCoinInfo> =
  coinList.reduce<Record<string, ICardanoCoinInfo>>(
    (list, coin) => ({
      ...list,
      [coin.id as CardanoId]: {
        family: coinFamiliesMap.cardano,
        id: coin.id,
        name: coin.name,
        abbr: coin.abbr,
        isTest: coin.isTest,
        isZeroPriceCoin: coin.isZeroPriceCoin,
        isUnderDevelopment: coin.isUnderDevelopment,
        coinGeckoId: coin.coinGeckoId,
        coinIndex: coin.coinIndex,
        feesUnit: coin.feesUnit,
        network: coin.network as CardanoNetwork,
        units: coin.units,
        color: coin.color,
      },
    }),
    {},
  );
