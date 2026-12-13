import { IInitializeTransactionParams } from '@cypherock/coin-support-interfaces';
import { getAccountAndCoin } from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';

import { getProtocolParams } from '../../services';
import { IPreparedCardanoTransaction } from '../transaction';

export const initializeTransaction = async (
  params: IInitializeTransactionParams,
): Promise<IPreparedCardanoTransaction> => {
  const { accountId, db } = params;
  const { coin } = await getAccountAndCoin(db, cardanoCoinList, accountId);

  const protocolParams = await getProtocolParams(coin.network);

  return {
    accountId,
    validation: {
      outputs: [],
      hasEnoughBalance: true,
      isValidFee: true,
      ownOutputAddressNotAllowed: [],
      zeroAmountNotAllowed: false,
      amountBelowMinimum: [],
    },
    userInputs: {
      outputs: [],
      isSendAll: false,
    },
    staticData: {
      network: coin.network,
      params: protocolParams,
    },
    computedData: {
      inputs: [],
      outputs: [],
      fee: '0',
      changeAmount: '0',
      ttl: 0,
      minOutputAmount: '0',
      fromAddress: undefined,
    },
  };
};
