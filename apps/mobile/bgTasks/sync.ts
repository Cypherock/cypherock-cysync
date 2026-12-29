import type { IAccount } from '@cypherock/db-interfaces';
import type { Observable, Observer } from 'rxjs';

import { keyDb } from '@/db/keyValueStore';
import { getDB } from '@/utils/db';
import { ensureDependencies } from '@/utils/dependencies';
import { GRAPH_MAX_DATA_POINTS } from '@/utils/graph/constants';
import logger from '@/utils/logger';

const coreServices = require('@cypherock/cysync-core-services');
const { coinFamiliesMap } = require('@cypherock/coins');

const allFamilies = (): string[] => Object.values(coinFamiliesMap);

/**
 * Sync passes that depend on nothing but the database, so the background
 * task can run them with no UI and no store. Errors resolve (not reject): one
 * failed pass must not stop the ones after it.
 */
const runSync = async (name: string, create: () => Observable<unknown>) => {
  // The chain libraries are injected after the first frame.
  await ensureDependencies();
  return new Promise<void>(resolve => {
    const observer: Observer<unknown> = {
      next: () => {},
      error: error => {
        logger.error(`Sync error: ${name}`, error as any);
        resolve();
      },
      complete: () => resolve(),
    };
    create().subscribe(observer);
  });
};

export const syncLatestPrices = (currency: string) =>
  runSync('prices', () =>
    coreServices.syncPrices({
      db: getDB(),
      families: allFamilies(),
      currency,
    }),
  );

export const syncPriceHistorySeries = (currency: string) =>
  runSync('priceHistories', () =>
    coreServices.syncPriceHistories({
      db: getDB(),
      families: allFamilies(),
      currency,
      maxDataPoints: GRAPH_MAX_DATA_POINTS,
    }),
  );

export const syncAccountsHeadless = (accounts: IAccount[], currency: string) =>
  runSync('accounts', () =>
    coreServices.syncAccounts({
      db: getDB(),
      accounts: accounts.filter(a => !a.isHidden),
      currency,
      keyDB: keyDb,
    }),
  );
