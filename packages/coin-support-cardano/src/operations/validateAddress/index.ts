import { IValidateAddressParams } from '@cypherock/coin-support-interfaces';
import { cardanoCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';

import { isValidOutputAddress } from '../../utils';

/**
 * Valid recipients are base and enterprise addresses on the coin's network,
 * i.e. the outputs the X1 firmware is able to verify and sign.
 */
export const validateAddress = (params: IValidateAddressParams) => {
  const { address, coinId } = params;
  const coin = cardanoCoinList[coinId];

  assert(coin, new Error(`Cannot find coin details for coin: ${coinId}`));

  return isValidOutputAddress(address, coin.network);
};
