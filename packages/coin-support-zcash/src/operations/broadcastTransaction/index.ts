import {
  getAccountAndCoin,
  insertOrUpdateTransactions,
} from '@cypherock/coin-support-utils';
import { zcashCoinList } from '@cypherock/coins';
import { BigNumber } from '@cypherock/cysync-utils';
import {
  ITransaction,
  ITransactionInputOutput,
  TransactionStatusMap,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';

import { IBroadcastZcashTransactionParams } from './types';

import {
  broadcastTransactionToBlockchain,
  getDerivedAddresses,
} from '../../services';

export const broadcastTransaction = async (
  params: IBroadcastZcashTransactionParams,
): Promise<ITransaction> => {
  const { db, signedTransaction, transaction } = params;
  const { account, coin } = await getAccountAndCoin(
    db,
    zcashCoinList,
    transaction.accountId,
  );

  const addresses = await getDerivedAddresses({
    xpub: account.xpubOrAddress,
    coinId: coin.id,
  });
  const myAddresses = addresses.tokens.map(e => e.name.toLowerCase());
  const txnHash = await broadcastTransactionToBlockchain(signedTransaction);

  const mapItems = (
    items: { address: string; value: number }[],
  ): ITransactionInputOutput[] =>
    items.map(item => ({
      address: item.address,
      amount: item.value.toString(),
      isMine: myAddresses.includes(item.address.toLowerCase()),
    }));

  const { inputs, outputs, shieldedOutput, fee } = transaction.computedData;

  const parsedTransaction: ITransaction = {
    hash: txnHash,
    fees: fee.toString(),
    amount: '0',
    status: TransactionStatusMap.pending,
    type: TransactionTypeMap.send,
    timestamp: Date.now(),
    blockHeight: -1,
    inputs: mapItems(inputs),
    outputs: mapItems(shieldedOutput ? [shieldedOutput, ...outputs] : outputs),
    confirmations: 0,
    accountId: account.__id,
    walletId: account.walletId,
    assetId: account.assetId,
    parentAssetId: account.parentAssetId,
    familyId: account.familyId,
    remarks: transaction.userInputs.outputs.map(output => output.remarks ?? ''),
  };

  const sumMine = (items: ITransactionInputOutput[]) =>
    items.reduce(
      (sum, item) => (item.isMine ? sum.plus(item.amount) : sum),
      new BigNumber(0),
    );

  let amount = sumMine(parsedTransaction.outputs).minus(
    sumMine(parsedTransaction.inputs),
  );

  if (amount.isPositive()) {
    parsedTransaction.type = TransactionTypeMap.receive;
  } else {
    amount = amount.abs().minus(parsedTransaction.fees);
  }

  parsedTransaction.amount = amount.abs().toString();

  const [addedTxn] = await insertOrUpdateTransactions(db, [parsedTransaction]);

  return addedTxn;
};
