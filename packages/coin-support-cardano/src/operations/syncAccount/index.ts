import {
  createSyncAccountsObservable,
  IGetAddressDetails,
} from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import {
  IAccount,
  IDatabase,
  ITransaction,
  ITransactionInputOutput,
  TransactionStatusMap,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';

import { ISyncCardanoAccountsParams } from './types';

import * as services from '../../services';
import { ICardanoAccount } from '../types';

const PAGE_SIZE = 50;
const MAX_PAGES = 20;

/** Sums lovelace per address so each address appears once */
const aggregateByAddress = (
  ios: services.ICardanoTxIo[],
  ownAddress: string,
): ITransactionInputOutput[] => {
  const totals = new Map<string, bigint>();
  for (const io of ios) {
    totals.set(
      io.address,
      (totals.get(io.address) ?? BigInt(0)) + BigInt(io.lovelace),
    );
  }

  return Array.from(totals.entries()).map(([address, amount]) => ({
    address,
    amount: amount.toString(),
    isMine: address === ownAddress,
  }));
};

const parseTransaction = (
  tx: services.ICardanoHistoryTransaction,
  account: IAccount,
  tipHeight: number,
): ITransaction => ({
  hash: tx.hash,
  amount: tx.amount,
  fees: tx.fee,
  // the server only returns confirmed (on-chain) transactions
  status: TransactionStatusMap.success,
  type:
    tx.type === 'send' ? TransactionTypeMap.send : TransactionTypeMap.receive,
  timestamp: tx.blockTime * 1000,
  blockHeight: tx.blockHeight,
  confirmations: Math.max(1, tipHeight - tx.blockHeight + 1),

  accountId: account.__id ?? '',
  walletId: account.walletId,
  assetId: account.assetId,
  parentAssetId: account.parentAssetId,
  familyId: account.familyId,

  inputs: aggregateByAddress(tx.inputs, account.xpubOrAddress),
  outputs: aggregateByAddress(tx.outputs, account.xpubOrAddress),
});

const isConfirmedInDatabase = async (
  db: IDatabase,
  accountId: string,
  hash: string,
) => {
  const existing = await db.transaction.getOne({ accountId, hash });
  return existing?.status === TransactionStatusMap.success;
};

/**
 * Pages through the history (newest first) until a page contains only
 * transactions that are already stored as confirmed.
 */
const fetchNewTransactions = async (
  db: IDatabase,
  account: IAccount,
  tipHeight: number,
): Promise<ITransaction[]> => {
  const { network } = cardanoCoinList[account.assetId];
  const transactions: ITransaction[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await services.getTransactions({
      address: account.xpubOrAddress,
      network,
      limit: PAGE_SIZE,
      page,
    });

    let hasUnknown = false;
    for (const tx of response.transactions) {
      if (!(await isConfirmedInDatabase(db, account.__id ?? '', tx.hash))) {
        hasUnknown = true;
        transactions.push(parseTransaction(tx, account, tipHeight));
      }
    }

    if (!response.hasMore || !hasUnknown) break;
  }

  return transactions;
};

const getAddressDetails: IGetAddressDetails<undefined> = async ({
  db,
  account,
}) => {
  const cardanoAccount = account as ICardanoAccount;
  const { network } = cardanoCoinList[account.assetId];

  const [balance, tip] = await Promise.all([
    services.getBalance(account.xpubOrAddress, network),
    services.getTip(network),
  ]);

  const transactions = await fetchNewTransactions(db, account, tip.height);

  const updatedAccountInfo: Partial<ICardanoAccount> = {
    balance: balance.balance,
    // UTxOs holding native tokens can't be spent by the device yet
    spendableBalance: balance.spendableBalance,
    extraData: cardanoAccount.extraData,
  };

  return {
    hasMore: false,
    nextIterationContext: undefined,
    transactions,
    updatedAccountInfo,
  };
};

export const syncAccount = (params: ISyncCardanoAccountsParams) =>
  createSyncAccountsObservable({
    ...params,
    getAddressDetails,
  });
