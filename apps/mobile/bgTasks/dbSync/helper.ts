import { syncAccounts } from '@/actions';
import { keyValueStore } from '@/db';
import type { IPriceHistory } from '@cypherock/db-interfaces';
import {
  setAccounts,
  setLanguage,
  setCurrency,
  setPriceHistories,
  setPriceInfos,
  setWallets,
  store,
} from '@/store';
import { updateCantonAuthTokens } from '@/store/canton';
import { fetchSupportedCurrencies, loadCurrency } from '@/store/currency';
import { setTransactions } from '@/store/transaction';
import { getDB } from '@/utils';
import logger from '@/utils/logger';
import { throttle } from 'lodash';

/**
 * The store freezes whatever it is given, walking every row and every nested
 * field on each reload. That walk stops at an object that is already frozen,
 * so freezing just the list keeps a reload of a few thousand rows cheap while
 * the list itself stays as immutable as before.
 */
const freezeList = <T>(list: T[]): T[] => Object.freeze(list) as T[];

/**
 * The database hands back a row's `history` as a live collection tied to the
 * open database, not an array: it cannot be sorted or copied like one, and
 * it must not outlive the read. The store gets a plain copy.
 */
const toPlainPriceHistory = (row: IPriceHistory): IPriceHistory => ({
  ...row,
  history: Array.from(row.history ?? [], point => ({
    timestamp: point.timestamp,
    price: point.price,
  })),
});

const createFuncWithErrorHandler =
  (name: string, func: (isFirst?: boolean) => Promise<any>) =>
  async (isFirst?: boolean) => {
    try {
      await func(isFirst);

      return true;
    } catch (error) {
      logger.error(`Error in ${name}`, error as any);
      return false;
    }
  };

const syncWalletsDb = createFuncWithErrorHandler('syncWalletsDb', async () => {
  const db = getDB();

  const wallets = await db.wallet.getAll(undefined, {
    sortBy: { key: 'name' },
  });
  store.dispatch(setWallets(wallets));
});

export const syncAccountsDb = createFuncWithErrorHandler(
  'syncAccountsDb',
  async isFirst => {
    const db = getDB();

    const accounts = await db.account.getAll(undefined, {
      sortBy: { key: 'name' },
    });
    store.dispatch(setAccounts(accounts));

    if (isFirst === true) {
      store.dispatch(syncAccounts({ accounts, isSyncAll: true }) as any);
    }
  },
);

const syncTransactionsDb = createFuncWithErrorHandler(
  'syncTransactionsDb',
  async () => {
    const db = getDB();

    const transactions = await db.transaction.getAll();
    store.dispatch(setTransactions(freezeList(transactions)));
  },
);

const syncPriceInfosDb = createFuncWithErrorHandler(
  'syncPriceInfosDb',
  async () => {
    const db = getDB();

    const priceInfos = await db.priceInfo.getAll();
    store.dispatch(setPriceInfos(priceInfos));
  },
);

const syncPriceHistoriesDb = createFuncWithErrorHandler(
  'syncPriceHistoriesDb',
  async () => {
    const db = getDB();

    const priceHistories = await db.priceHistory.getAll();
    store.dispatch(
      setPriceHistories(freezeList(priceHistories.map(toPlainPriceHistory))),
    );
  },
);

export const syncAllDb = async () => {
  await syncAccountsDb();
  await syncWalletsDb();
  await syncTransactionsDb();
  await syncPriceInfosDb();
  await syncPriceHistoriesDb();

  store.dispatch(setLanguage((await keyValueStore.appLanguage.get()) as any));

  const cantonAuthTokens = await keyValueStore.cantonAuthTokens.get();
  if (cantonAuthTokens?.accessToken && cantonAuthTokens?.refreshToken) {
    store.dispatch(updateCantonAuthTokens({ cantonAuthTokens }));
  }

  await store.dispatch(loadCurrency() as any);
  store.dispatch(fetchSupportedCurrencies() as any);
};

interface CollectionChanges {
  insertions?: unknown[];
  deletions?: unknown[];
  newModifications?: unknown[];
  oldModifications?: unknown[];
}

/**
 * Realm calls a listener once when it is added, with no changes; the store
 * was loaded just before that, so reloading again would only repeat the work.
 */
const hasChanges = (changes?: CollectionChanges) =>
  !changes ||
  Boolean(
    changes.insertions?.length ||
    changes.deletions?.length ||
    changes.newModifications?.length ||
    changes.oldModifications?.length,
  );

const throttleDbFunction = (func: () => Promise<boolean>) => {
  const throttled = throttle(() => func(), 3000, { leading: true });

  return (_collection?: unknown, changes?: CollectionChanges) => {
    if (hasChanges(changes)) throttled();
  };
};

export const addListeners = () => {
  const db = getDB();

  db.wallet.addListener('change', throttleDbFunction(syncWalletsDb));
  db.account.addListener('change', throttleDbFunction(syncAccountsDb));
  db.transaction.addListener('change', throttleDbFunction(syncTransactionsDb));
  db.priceInfo.addListener('change', throttleDbFunction(syncPriceInfosDb));
  db.priceHistory.addListener(
    'change',
    throttleDbFunction(syncPriceHistoriesDb),
  );
};

export const removeListeners = () => {
  const db = getDB();

  db.wallet.removeAllListener();
  db.account.removeAllListener();
  db.transaction.removeAllListener();
  db.priceInfo.removeAllListener();
  db.priceHistory.removeAllListener();
};
