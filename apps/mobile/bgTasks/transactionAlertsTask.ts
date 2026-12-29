import { requireOptionalNativeModule } from 'expo';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { createTimersHold } from './headlessTimers';

/**
 * Background refresh behind transaction notifications.
 *
 * With the app closed nothing else syncs, so the OS wakes this task
 * periodically (no more than every 15 minutes, at its own discretion; never on
 * iOS after the user force-quits the app). It runs the same account sync the
 * open app does, then hands the transaction table to the notifier, which
 * posts only what is new.
 *
 * iOS runs it as an app refresh (about 30 seconds) or a processing task
 * (minutes, rarely). The sync can outlast a refresh, so on iOS the notifier
 * runs on whatever has synced by `IOS_FIRST_NOTIFY_MS`, and again if the sync
 * then finishes in time.
 *
 * This module is imported from the app entry, before any screen: the OS may
 * start the JS runtime only to run the task (Android does so headless, with no
 * UI mounted). The sync stack is required inside the task, not here, so app
 * startup does not pay for it.
 */
export const TRANSACTION_ALERTS_TASK = 'transaction-alerts-sync';

// The logger pulls in every coin-support package; see above.
const getLogger = () => require('@/utils/logger').default;

/** Minutes between runs we ask for; the OS treats it as a lower bound. */
const MINIMUM_INTERVAL_MINUTES = 15;

/** Well inside the ~30 s iOS gives an app-refresh run. */
const IOS_FIRST_NOTIFY_MS = 20_000;

type RunOutcome = 'checked' | 'offline' | 'skipped' | 'expired' | 'failed';

interface PassResult {
  outcome: RunOutcome;
  posted: number;
}

const delay = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

type BackgroundTaskApi = typeof import('expo-background-task');
type TaskManagerApi = typeof import('expo-task-manager');

const loadNative = (): {
  BackgroundTask: BackgroundTaskApi;
  TaskManager: TaskManagerApi;
} | null => {
  // A dev client built before these modules would throw on import.
  if (
    !requireOptionalNativeModule('ExpoBackgroundTask') ||
    !requireOptionalNativeModule('ExpoTaskManager')
  ) {
    return null;
  }
  return {
    BackgroundTask: require('expo-background-task'),
    TaskManager: require('expo-task-manager'),
  };
};

const native = loadNative();

const holdTimers = createTimersHold('TransactionAlertsKeepTimers');

const isOnline = async (): Promise<boolean> => {
  const state = await Network.getNetworkStateAsync();
  return state.isConnected !== false && state.isInternetReachable !== false;
};

const runBackgroundPass = async (
  expired: Promise<void>,
): Promise<PassResult> => {
  if (!(await isOnline())) return { outcome: 'offline', posted: 0 };

  // The root layout loads these when there is a UI; a headless start has none.
  require('@/polyfills');
  const { keyValueStore } = require('@/db/keyValueStore');
  if (!(await keyValueStore.isOnboardingCompleted.get())) {
    return { outcome: 'skipped', posted: 0 };
  }

  const { openAppDatabase } = require('@/db/openDatabase');
  const {
    ensureDependencies,
    setCoreDependencies,
  } = require('@/utils/dependencies');
  const { syncAccountsHeadless } = require('@/bgTasks/sync');
  const {
    notifyTransactionChanges,
  } = require('@/utils/pushNotifications/notify');

  // Each is a no-op, or repeats the same setup, when the UI already booted
  // in this runtime.
  setCoreDependencies();
  const db = await openAppDatabase();
  await ensureDependencies();

  const accounts = await db.account.getAll();
  if (accounts.length === 0) return { outcome: 'skipped', posted: 0 };
  const currency = (await keyValueStore.preferredCurrency.get()) || 'usd';
  const accountIds = accounts.map((a: { __id?: string }) => a.__id ?? '');
  const notify = async (): Promise<number> =>
    notifyTransactionChanges({
      transactions: await db.transaction.getAll(),
      accountIds,
    });

  return notifyAsSynced({
    synced: syncAccountsHeadless(accounts, currency),
    expired,
    notify,
    platform: Platform.OS,
  });
};

/**
 * Runs the notifier once the sync is done. On iOS, where an app-refresh run
 * is cut off after about 30 seconds, it first runs on whatever has synced by
 * `firstNotifyMs` (or by the OS's expiry warning), then again if the sync
 * still finishes in time.
 */
export const notifyAsSynced = async ({
  synced,
  expired,
  notify,
  platform,
  firstNotifyMs = IOS_FIRST_NOTIFY_MS,
}: {
  synced: Promise<unknown>;
  expired: Promise<void>;
  notify: () => Promise<number>;
  platform: string;
  firstNotifyMs?: number;
}): Promise<PassResult> => {
  const done = synced.then(() => 'synced' as const);
  // Raced below; a failure after the run gave up must not go unhandled.
  done.catch(() => undefined);
  const expiry = expired.then(() => 'expired' as const);

  if (platform !== 'ios') {
    await done;
    return { outcome: 'checked', posted: await notify() };
  }

  const first = await Promise.race([
    done,
    expiry,
    delay(firstNotifyMs).then(() => 'late' as const),
  ]);
  let posted = await notify();
  if (first === 'expired') return { outcome: 'expired', posted };
  if (first === 'late') {
    if ((await Promise.race([done, expiry])) === 'expired') {
      return { outcome: 'expired', posted };
    }
    posted += await notify();
  }
  return { outcome: 'checked', posted };
};

if (native) {
  const { BackgroundTask, TaskManager } = native;
  TaskManager.defineTask(TRANSACTION_ALERTS_TASK, async () => {
    let releaseTimers = () => {};
    let onExpired = () => {};
    const expired = new Promise<void>(resolve => {
      onExpired = resolve;
    });
    const expiry =
      Platform.OS === 'ios'
        ? BackgroundTask.addExpirationListener(() => onExpired())
        : null;
    const startedAt = Date.now();
    let result: PassResult = { outcome: 'failed', posted: 0 };
    try {
      releaseTimers = await holdTimers();
      result = await runBackgroundPass(expired);
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch (error) {
      getLogger().error('Transaction notifications: background pass failed', {
        error,
      });
      return BackgroundTask.BackgroundTaskResult.Failed;
    } finally {
      try {
        getLogger().info('Transaction notifications: background run', {
          ...result,
          seconds: Math.round((Date.now() - startedAt) / 1000),
          platform: Platform.OS,
        });
      } catch {
        // Reporting must not turn a finished run into a failed one.
      }
      expiry?.remove();
      releaseTimers();
    }
  });
}

/**
 * Keeps the background task registered exactly while it has something to
 * do: notifications allowed and the OS letting the app run in the
 * background. Safe to call on every foreground.
 */
export const syncTransactionAlertsTaskRegistration = async () => {
  if (!native) return;
  const { BackgroundTask, TaskManager } = native;
  try {
    const [permission, status, registered] = await Promise.all([
      Notifications.getPermissionsAsync(),
      BackgroundTask.getStatusAsync(),
      TaskManager.isTaskRegisteredAsync(TRANSACTION_ALERTS_TASK),
    ]);
    const wanted =
      permission.granted &&
      status === BackgroundTask.BackgroundTaskStatus.Available;
    if (wanted && !registered) {
      await BackgroundTask.registerTaskAsync(TRANSACTION_ALERTS_TASK, {
        minimumInterval: MINIMUM_INTERVAL_MINUTES,
      });
      getLogger().info('Transaction notifications: background task registered');
    } else if (!wanted && registered) {
      await BackgroundTask.unregisterTaskAsync(TRANSACTION_ALERTS_TASK);
      getLogger().info(
        'Transaction notifications: background task unregistered',
      );
    }
  } catch (error) {
    getLogger().warn('Transaction notifications: task registration failed', {
      error,
    });
  }
};
