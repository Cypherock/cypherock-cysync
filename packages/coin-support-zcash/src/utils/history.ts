import { assert, BigNumber } from '@cypherock/cysync-utils';
import {
  ITransactionInputOutput,
  IAccount,
  ITransaction,
  TransactionStatusMap,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';

import { hexToBytes } from '@noble/hashes/utils';

import type { IBlockbookTransaction } from '../services/blockbook';

import logger from './logger';
import { parseTransaction } from './transaction';

// Address shown where the other side of a transaction is in the shielded
// pool. The UI maps it to a "Shielded address" label.
export const SHIELDED_ADDRESS = 'shielded';

const mapAddressItems = (
  items: { addresses?: string[]; value: string }[],
  myAddresses: string[],
  txid: string,
) => {
  const result: ITransactionInputOutput[] = [];

  for (const item of items) {
    if (!item.addresses || item.addresses.length <= 0) {
      logger.warn('No addresses found in blockbook transaction item');
      logger.warn({ ...item, id: txid });
      continue;
    }

    const address = item.addresses[0];
    result.push({
      address,
      amount: item.value,
      isMine: myAddresses.includes(address.toLowerCase()),
    });
  }

  return result;
};

/**
 * Value moved by the Ironwood bundle of a v6 tx: negative into the shielded
 * pool. Undefined when the tx is not one this app can parse (Blockbook does
 * not read shielded parts).
 */
const getValueBalance = (transaction: IBlockbookTransaction) => {
  if (!transaction.hex) return undefined;
  try {
    const tx = parseTransaction(hexToBytes(transaction.hex));
    return tx.ironwood?.valueBalance;
  } catch {
    return undefined;
  }
};

const sumOf = (items: ITransactionInputOutput[]) =>
  items.reduce((sum, item) => sum.plus(item.amount), new BigNumber(0));

export const mapBlockbookTxnToDb = (
  account: IAccount,
  transactions: IBlockbookTransaction[] = [],
  myAddresses: string[] = [],
): ITransaction[] => {
  assert(account.__id, 'Account id is not defined');

  const result: ITransaction[] = [];

  for (const transaction of transactions) {
    const inputs = mapAddressItems(
      transaction.vin ?? [],
      myAddresses,
      transaction.txid,
    );
    const outputs = mapAddressItems(
      transaction.vout ?? [],
      myAddresses,
      transaction.txid,
    );
    let fees = new BigNumber(transaction.fees ?? 0);

    const valueBalance = getValueBalance(transaction);
    if (valueBalance !== undefined && valueBalance !== 0) {
      const shielded = {
        address: SHIELDED_ADDRESS,
        amount: Math.abs(valueBalance).toString(),
        isMine: false,
      };
      if (valueBalance < 0) outputs.push(shielded);
      else inputs.push(shielded);
      // fee = transparent in - transparent out + value balance
      fees = sumOf(inputs).minus(sumOf(outputs));
    } else if (inputs.length === 0) {
      // Funded from the shielded pool by a tx this app cannot parse
      inputs.push({
        address: SHIELDED_ADDRESS,
        amount: sumOf(outputs).plus(fees).toString(),
        isMine: false,
      });
    }

    const parsedTransaction: ITransaction = {
      hash: transaction.txid,
      fees: fees.toString(),
      amount: '0',
      status:
        transaction.confirmations > 1
          ? TransactionStatusMap.success
          : TransactionStatusMap.pending,
      type: TransactionTypeMap.receive,
      timestamp: transaction.blockTime * 1000,
      blockHeight: transaction.blockHeight,
      inputs,
      outputs,
      confirmations: transaction.confirmations,
      accountId: account.__id,
      walletId: account.walletId,
      assetId: account.assetId,
      parentAssetId: account.assetId,
      familyId: account.familyId,
    };

    const mine = (items: ITransactionInputOutput[]) =>
      sumOf(items.filter(item => item.isMine));

    let amount = mine(outputs).minus(mine(inputs));

    parsedTransaction.type = amount.isPositive()
      ? TransactionTypeMap.receive
      : TransactionTypeMap.send;

    if (parsedTransaction.type === TransactionTypeMap.send) {
      amount = amount.abs().minus(parsedTransaction.fees);
    }

    parsedTransaction.amount = amount.abs().toString();

    result.push(parsedTransaction);
  }

  return result;
};
