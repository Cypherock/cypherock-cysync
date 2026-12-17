import { IInitializeTransactionParams } from '@cypherock/coin-support-interfaces';
import { getAccountAndCoin } from '@cypherock/coin-support-utils';
import { zcashCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';

import { ZcashError, ZcashErrorType } from '../../errors';
import { getChainInfo, getFees, getUtxos } from '../../services';
import { SUPPORTED_BRANCH_ID } from '../../utils';
import { IPreparedZcashTransaction } from '../transaction';

export const initializeTransaction = async (
  params: IInitializeTransactionParams,
): Promise<IPreparedZcashTransaction> => {
  const { accountId, db } = params;
  const { account, coin } = await getAccountAndCoin(
    db,
    zcashCoinList,
    accountId,
  );

  const [fees, chainInfo, utxos] = await Promise.all([
    getFees(),
    getChainInfo(),
    getUtxos({ xpub: account.xpubOrAddress, coinId: coin.id }),
  ]);

  // After a network upgrade the X1 app must be updated before it can sign
  assert(
    chainInfo.consensusBranchId.toLowerCase() === SUPPORTED_BRANCH_ID,
    new ZcashError(
      ZcashErrorType.NETWORK_UPGRADED,
      `Zcash network upgraded (branch ${chainInfo.consensusBranchId}), update your X1 Vault`,
    ),
  );

  return {
    accountId,
    validation: {
      outputs: [],
      hasEnoughBalance: true,
      isValidFee: true,
      isNotOverDustThreshold: [],
      ownOutputAddressNotAllowed: [],
      zeroAmountNotAllowed: false,
      isMemoTooLong: false,
    },
    userInputs: {
      outputs: [],
      isSendAll: false,
    },
    staticData: {
      utxos,
      marginalFee: fees.marginalFee,
      graceActions: fees.graceActions,
      blockHeight: chainInfo.height,
      consensusBranchId: chainInfo.consensusBranchId.toLowerCase(),
    },
    computedData: {
      version: 5,
      fee: 0,
      inputs: [],
      outputs: [],
      expiryHeight: 0,
    },
  };
};
