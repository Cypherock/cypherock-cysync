import {
  createSyncAccountsObservable,
  IGetAddressDetails,
} from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';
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
import { classifyAccountTransaction } from '../../utils';
import {
  fetchAccountState,
  getSpendableBalance,
  sumLovelace,
} from '../accountState';
import { ICardanoAccount } from '../types';

const PAGE_SIZE = 50;
const MAX_PAGES = 20;

/** Sums lovelace per address so each address appears once */
const aggregateByAddress = (
  ios: services.ICardanoTxIo[],
  own: Set<string>,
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
    isMine: own.has(address),
  }));
};

const parseTransaction = (
  tx: services.ICardanoAccountTransaction,
  account: IAccount,
  own: Set<string>,
  tipHeight: number,
): ITransaction => {
  const { isSend, amount } = classifyAccountTransaction(tx, own);

  return {
    hash: tx.hash,
    amount: amount.toString(),
    fees: tx.fee,
    // the server only returns confirmed (on-chain) transactions
    status: TransactionStatusMap.success,
    type: isSend ? TransactionTypeMap.send : TransactionTypeMap.receive,
    timestamp: tx.blockTime * 1000,
    blockHeight: tx.blockHeight,
    confirmations: Math.max(1, tipHeight - tx.blockHeight + 1),

    accountId: account.__id ?? '',
    walletId: account.walletId,
    assetId: account.assetId,
    parentAssetId: account.parentAssetId,
    familyId: account.familyId,

    inputs: aggregateByAddress(tx.inputs, own),
    outputs: aggregateByAddress(tx.outputs, own),
  };
};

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
  account: ICardanoAccount,
  own: Set<string>,
  tipHeight: number,
): Promise<ITransaction[]> => {
  const { network } = cardanoCoinList[account.assetId];
  const transactions: ITransaction[] = [];

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await services.getAccountTransactions({
      stakeAddress: account.xpubOrAddress,
      network,
      limit: PAGE_SIZE,
      page,
    });

    let hasUnknown = false;
    for (const tx of response.transactions) {
      if (!(await isConfirmedInDatabase(db, account.__id ?? '', tx.hash))) {
        hasUnknown = true;
        transactions.push(parseTransaction(tx, account, own, tipHeight));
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
  const { extraData } = cardanoAccount;
  assert(
    extraData?.xpub,
    new Error('Cardano account has no xpub, it has to be added again'),
  );
  const { network } = cardanoCoinList[account.assetId];

  const [state, tip] = await Promise.all([
    fetchAccountState({
      accountXpub: extraData.xpub,
      stakePublicKey: extraData.stakePublicKey,
      stakeAddress: extraData.stakeAddress,
      network,
    }),
    services.getTip(network),
  ]);

  const own = new Set(state.addresses.map(a => a.address));
  const transactions = await fetchNewTransactions(
    db,
    cardanoAccount,
    own,
    tip.height,
  );

  // re-read: the account settings (e.g. single address mode) may have been
  // changed while this sync was running
  const latest = (await db.account.getOne({ __id: account.__id })) as
    | ICardanoAccount
    | undefined;

  const updatedAccountInfo: Partial<ICardanoAccount> = {
    balance: sumLovelace(state.utxos).toString(),
    spendableBalance: getSpendableBalance(state).toString(),
    extraData: {
      ...extraData,
      ...latest?.extraData,
      addresses: state.addresses,
    },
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
