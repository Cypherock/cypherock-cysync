import axios from 'axios';

import { config } from '../config';
import { getAsset } from '../db';

const baseURL = `${config.API_CYPHEROCK}/price`;

export const getLatestPrices = async (
  coinIds: { parentAssetId: string; assetId: string }[],
  currency: string,
): Promise<{ assetId: string; price: number }[]> => {
  const isZeroPrice = (id: { parentAssetId: string; assetId: string }) =>
    !!getAsset(id.parentAssetId, id.assetId).isZeroPriceCoin;

  // zero-price coins (e.g. testnets) are never sent to the price API
  const zeroPriceResult = coinIds
    .filter(isZeroPrice)
    .map(id => ({ assetId: id.assetId, price: 0 }));

  const pricedCoinIds = coinIds.filter(id => !isZeroPrice(id));
  if (pricedCoinIds.length === 0) return zeroPriceResult;

  const coinGeckoIds = pricedCoinIds.map(
    id => getAsset(id.parentAssetId, id.assetId).coinGeckoId,
  );

  const vsCurrencies = currency === 'usd' ? [currency] : ['usd', currency];
  const response = await axios.post(`${baseURL}/current`, {
    vsCurrencies,
    ids: coinGeckoIds,
  });

  const result: { assetId: string; price: number }[] = pricedCoinIds
    .filter(
      id =>
        response.data.data[
          getAsset(id.parentAssetId, id.assetId).coinGeckoId
        ]?.[currency] !== undefined,
    )
    .map(id => ({
      assetId: id.assetId,
      price:
        response.data.data[getAsset(id.parentAssetId, id.assetId).coinGeckoId][
          currency
        ],
    }));

  return [...result, ...zeroPriceResult];
};

export const getPriceHistory = async (
  coinId: { parentAssetId: string; assetId: string },
  currency: string,
  days: number,
): Promise<number[][]> => {
  const { coinGeckoId, isZeroPriceCoin } = getAsset(
    coinId.parentAssetId,
    coinId.assetId,
  );

  if (isZeroPriceCoin) {
    return [];
  }

  const url = `${baseURL}/history`;

  const response = await axios.post(url, {
    id: coinGeckoId,
    vsCurrency: currency,
    days,
  });

  return response.data.data ?? [];
};
