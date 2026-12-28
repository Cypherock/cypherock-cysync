import { describe, expect, test } from '@jest/globals';

import {
  btcCoinList,
  evmCoinList,
  solanaCoinList,
  nearCoinList,
  xrpCoinList,
  starknetCoinList,
  icpCoinList,
  stellarCoinList,
  cantonCoinList,
  siaCoinList,
  cardanoCoinList,
} from '../src';

describe('01. All ids should be unique', () => {
  const btcIds = Object.keys(btcCoinList);
  const evmIds = Object.keys(evmCoinList);
  const nearIds = Object.keys(nearCoinList);
  const solanaIds = Object.keys(solanaCoinList);
  const xrpIds = Object.keys(xrpCoinList);
  const starknetIds = Object.keys(starknetCoinList);
  const icpIds = Object.keys(icpCoinList);
  const stellarIds = Object.keys(stellarCoinList);
  const cantonIds = Object.keys(cantonCoinList);
  const siaIds = Object.keys(siaCoinList);
  const cardanoIds = Object.keys(cardanoCoinList);

  const idSet = new Set<string>();

  const testCases = [
    {
      coin: 'Bitcoin',
      listName: 'btcCoinList',
      ids: btcIds,
    },
    {
      coin: 'Evm',
      listName: 'evmCoinList',
      ids: evmIds,
    },
    {
      coin: 'Near',
      listName: 'nearCoinList',
      ids: nearIds,
    },
    {
      coin: 'Solana',
      listName: 'solanaCoinList',
      ids: solanaIds,
    },
    {
      coin: 'Xrp',
      listName: 'xrpCoinList',
      ids: xrpIds,
    },
    {
      coin: 'Starknet',
      listName: 'starknetCoinList',
      ids: starknetIds,
    },
    {
      coin: 'Icp',
      listName: 'icpCoinList',
      ids: icpIds,
    },
    {
      coin: 'Stellar',
      listName: 'stellarCoinList',
      ids: stellarIds,
    },
    {
      coin: 'Canton',
      listName: 'cantonCoinList',
      ids: cantonIds,
    },
    {
      coin: 'Sia',
      listName: 'siaCoinList',
      ids: siaIds,
    },
    {
      coin: 'Cardano',
      listName: 'cardanoCoinList',
      ids: cardanoIds,
    },
  ];

  testCases.forEach(testCase => {
    describe(`${testCase.coin} should have unique ids`, () => {
      for (const id of testCase.ids) {
        test(`${testCase.listName} should have unique id: ${id}`, async () => {
          expect(idSet.has(id)).toEqual(false);
          idSet.add(id);
        });
      }
    });
  });
});
