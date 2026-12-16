import { ITransaction } from '@cypherock/db-interfaces';
import {
  IGetAddressDetails,
  createSyncAccountsObservable,
  getLatestTransactionBlock,
} from '@cypherock/coin-support-utils';

import { ISyncZcashAccountsParams } from './types';

import { ZcashDerivationSchemeMap } from '../createAccounts/schemes/types';

import {
  getDerivedAddresses,
  getXpubDetails,
  IDerivedAddresses,
  mapBlockbookTxnToDb,
  SHIELDED_ADDRESS,
} from '../../services';

const PER_PAGE_TXN_LIMIT = 100;

/**
 * Blockbook cannot read the shielded recipient, so a synced send to u1 has
 * a placeholder output. Keep the u1 address saved when this app sent it.
 */
export const keepSentShieldedAddresses = async (
  db: Parameters<IGetAddressDetails<any>>[0]['db'],
  transactions: ITransaction[],
) => {
  for (const transaction of transactions) {
    const placeholder = transaction.outputs.find(
      output => output.address === SHIELDED_ADDRESS,
    );
    if (placeholder) {
      const saved = await db.transaction.getOne({
        hash: transaction.hash,
        accountId: transaction.accountId,
      });
      const savedOutput = saved?.outputs.find(output =>
        output.address.startsWith('u1'),
      );
      if (savedOutput) placeholder.address = savedOutput.address;
    }
  }
};

const getAddressDetails: IGetAddressDetails<{
  page: number;
  afterBlock?: number;
  derivedAddresses: IDerivedAddresses;
}> = async ({ db, account, iterationContext }) => {
  const afterBlock =
    iterationContext?.afterBlock ??
    (await getLatestTransactionBlock(db, {
      accountId: account.__id,
    }));

  const derivedAddresses =
    iterationContext?.derivedAddresses ??
    (await getDerivedAddresses({
      xpub: account.xpubOrAddress,
      coinId: account.assetId,
    }));

  let hasMore = false;
  let page = iterationContext?.page ?? 1;

  const xpub = account.xpubOrAddress;

  const updatedAccountInfo = {
    // Accounts made before the scheme was named have '' and show no tag
    derivationScheme: ZcashDerivationSchemeMap.transparent,
    balance: account.balance,
    extraData: {
      ...(account.extraData ?? {}),
    },
  };

  const xpubDetails = await getXpubDetails({
    xpub,
    coinId: account.assetId,
    from: afterBlock,
    page,
    limit: PER_PAGE_TXN_LIMIT,
  });

  updatedAccountInfo.balance = xpubDetails.balance;
  updatedAccountInfo.extraData.unconfirmedBalance =
    xpubDetails.unconfirmedBalance;

  const transactions = mapBlockbookTxnToDb(
    account,
    xpubDetails.transactions,
    derivedAddresses.tokens.map(e => e.name.toLowerCase()),
  );
  await keepSentShieldedAddresses(db, transactions);

  hasMore = Boolean(
    xpubDetails.page &&
      xpubDetails.totalPages &&
      xpubDetails.totalPages > xpubDetails.page,
  );
  page = xpubDetails.page + 1;

  return {
    hasMore,
    transactions,
    updatedAccountInfo,
    nextIterationContext: { page, afterBlock, derivedAddresses },
  };
};

export const syncAccount = (params: ISyncZcashAccountsParams) =>
  createSyncAccountsObservable({
    ...params,
    getAddressDetails,
  });
