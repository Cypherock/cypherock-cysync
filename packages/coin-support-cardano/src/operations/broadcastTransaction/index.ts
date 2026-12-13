import {
  getAccountAndCoin,
  insertOrUpdateTransactions,
} from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import {
  ITransaction,
  TransactionStatusMap,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';

import { IBroadcastCardanoTransactionParams } from './types';

import { broadcastTransaction as broadcastToServer } from '../../services';

export const broadcastTransaction = async (
  params: IBroadcastCardanoTransactionParams,
): Promise<ITransaction> => {
  const { db, signedTransaction, transaction } = params;
  const { account, coin } = await getAccountAndCoin(
    db,
    cardanoCoinList,
    transaction.accountId,
  );

  const { inputs, outputs, fee } = transaction.computedData;
  const myAddress = account.xpubOrAddress;
  const [recipient] = outputs;

  const { hash } = await broadcastToServer(signedTransaction, coin.network);

  const totalInput = inputs.reduce(
    (acc, input) => acc + BigInt(input.lovelace),
    BigInt(0),
  );

  const parsedTransaction: ITransaction = {
    hash,
    fees: fee,
    amount: recipient.lovelace,
    status: TransactionStatusMap.pending,
    type: TransactionTypeMap.send,
    timestamp: Date.now(),
    blockHeight: -1,
    inputs: [
      {
        address: myAddress,
        amount: totalInput.toString(),
        isMine: true,
      },
    ],
    outputs: outputs.map(output => ({
      address: output.address,
      amount: output.lovelace,
      isMine: output.address === myAddress,
    })),
    confirmations: 0,
    accountId: account.__id,
    walletId: account.walletId,
    assetId: account.assetId,
    parentAssetId: account.parentAssetId,
    familyId: account.familyId,
    parentAccountId: account.parentAccountId,
    remarks: [transaction.userInputs.outputs[0].remarks ?? ''],
  };

  const [addedTxn] = await insertOrUpdateTransactions(db, [parsedTransaction]);

  return addedTxn;
};
