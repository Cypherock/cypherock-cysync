import { zcashCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';

import { getAddressType } from '../../utils';

/** Mainnet t1, t3, or u1 with an Orchard (Ironwood) receiver. */
export const validateAddress = (params: {
  address: string;
  coinId: string;
}) => {
  const { address, coinId } = params;
  const coin = zcashCoinList[coinId];

  assert(coin, new Error(`Cannot find coin details for coin: ${coinId}`));

  return getAddressType(address) !== undefined;
};
