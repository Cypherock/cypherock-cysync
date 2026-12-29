import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { syncAccounts } from '@/actions/account/sync';
import { syncLatestPrices, syncPriceHistorySeries } from '@/bgTasks/sync';
import {
  selectAccounts,
  selectCurrency,
  selectNetwork,
  store,
  useAppSelector,
} from '@/store';
import logger from '@/utils/logger';

/**
 * Heartbeat driving the job scheduler. Latest prices are refreshed on every
 * beat; the other jobs run when their own interval has elapsed. The core
 * sync layer skips coins refreshed within the last 60s, so beats are cheap
 * when nothing expired.
 */
export const PRICE_SYNC_INTERVAL_MS = 60 * 1000;

/**
 * How often price histories are re-checked. The core sync layer keeps its
 * own expiry per series, so this only bounds how quickly an expired series
 * is noticed.
 */
export const PRICE_HISTORY_SYNC_INTERVAL_MS = 15 * 60 * 1000;

/** How often account balances and transactions are refreshed. */
export const ACCOUNT_SYNC_INTERVAL_MS = 5 * 60 * 1000;

interface SyncJob {
  /** Guards against overlapping runs of the same job. */
  inFlight: boolean;
  /** Completion time of the last successful run; 0 forces a run. */
  lastRanAt: number;
  intervalMs: number;
  /**
   * Set when the job was made due while a run was in flight: that run read
   * its inputs before the change, so it must not count as up to date.
   */
  staleWhileRunning: boolean;
}

const createJob = (intervalMs: number): SyncJob => ({
  inFlight: false,
  lastRanAt: 0,
  intervalMs,
  staleWhileRunning: false,
});

/** Make a job due on the next tick, including one that is running now. */
const invalidateJob = (job: SyncJob) => {
  job.lastRanAt = 0;
  if (job.inFlight) job.staleWhileRunning = true;
};

/**
 * Keeps prices, price histories and account data fresh while the app is
 * open, mounted once with the home tabs. Each job has its own in-flight
 * guard and last-run clock, so a slow job never delays the others. All
 * writes land in the database, whose change listeners mirror them into the
 * store, so nothing here touches the UI.
 */
export const BackgroundSyncTask: React.FC = () => {
  const { active: isOnline } = useAppSelector(selectNetwork);
  const { accounts } = useAppSelector(selectAccounts);
  const { currentCurrency } = useAppSelector(selectCurrency);

  const jobsRef = useRef({
    // Interval 0: runs on every heartbeat. lastRanAt is stamped at
    // completion, so a 60s interval checked by a 60s heartbeat would skip
    // every other beat.
    prices: createJob(0),
    histories: createJob(PRICE_HISTORY_SYNC_INTERVAL_MS),
    accounts: createJob(ACCOUNT_SYNC_INTERVAL_MS),
  });

  const dataRef = useRef({ isOnline, accounts, currency: currentCurrency });
  dataRef.current = { isOnline, accounts, currency: currentCurrency };

  const runJob = useCallback(
    async (job: SyncJob, name: string, work: () => Promise<unknown>) => {
      if (job.inFlight) return;
      if (Date.now() - job.lastRanAt < job.intervalMs) return;

      job.inFlight = true;
      job.staleWhileRunning = false;
      try {
        await work();
        job.lastRanAt = job.staleWhileRunning ? 0 : Date.now();
      } catch (error) {
        // Leave lastRanAt unchanged so the next beat retries.
        logger.error(`Background sync job failed: ${name}`, error as any);
      } finally {
        job.inFlight = false;
      }
    },
    [],
  );

  const tick = useCallback(() => {
    const { isOnline: online, accounts: current, currency } = dataRef.current;

    if (!online) return;
    if (AppState.currentState !== 'active') return;
    if (current.length === 0) return;

    const fiat = currency || 'usd';
    const jobs = jobsRef.current;

    // Fired independently on purpose: a slow job must not delay the rest.
    void runJob(jobs.prices, 'prices', () => syncLatestPrices(fiat));
    void runJob(jobs.histories, 'priceHistories', () =>
      syncPriceHistorySeries(fiat),
    );

    // The loading screen and pull-to-refresh sync accounts too; count their
    // runs, and stay out of the way of one that is under way.
    const { lastSyncedAt, syncState } = store.getState().accountSync;
    jobs.accounts.lastRanAt = Math.max(
      jobs.accounts.lastRanAt,
      lastSyncedAt ?? 0,
    );
    if (syncState === 'syncing') return;
    void runJob(jobs.accounts, 'accounts', () =>
      store.dispatch(syncAccounts({ accounts: current, isSyncAll: true })),
    );
  }, [runJob]);

  useFocusEffect(
    useCallback(() => {
      tick();

      const interval = setInterval(tick, PRICE_SYNC_INTERVAL_MS);

      const appStateSubscription = AppState.addEventListener(
        'change',
        state => {
          if (state === 'active') tick();
        },
      );

      return () => {
        clearInterval(interval);
        appStateSubscription.remove();
      };
    }, [tick]),
  );

  // A new currency has no cached prices or history series.
  useEffect(() => {
    invalidateJob(jobsRef.current.prices);
    invalidateJob(jobsRef.current.histories);
    tick();
  }, [currentCurrency, tick]);

  // Re-sync as soon as connectivity returns, and once accounts are loaded.
  const hasAccounts = accounts.length > 0;
  useEffect(() => {
    if (isOnline && hasAccounts) tick();
  }, [isOnline, hasAccounts, tick]);

  return null;
};
