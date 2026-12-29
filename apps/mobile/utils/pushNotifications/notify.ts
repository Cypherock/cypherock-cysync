import type { ITransaction } from '@cypherock/db-interfaces';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  getDefaultLang,
  getLangStrings,
  type Language,
  type LanguageStrings,
} from '@/constants/i18n';
import { keyValueStore } from '@/db/keyValueStore';
import { getDB } from '@/utils/db';
import logger from '@/utils/logger';

import { detectTransactionAlerts } from './alerts';
import { buildTransactionAlertContent } from './content';

export const TRANSACTION_CHANNEL_ID = 'transactions';

let channelReady: Promise<unknown> | undefined;

const ensureChannel = (strings: LanguageStrings) => {
  if (Platform.OS !== 'android') return Promise.resolve();
  if (!channelReady) {
    channelReady = Notifications.setNotificationChannelAsync(
      TRANSACTION_CHANNEL_ID,
      {
        name: strings.notifications.push.channelName,
        importance: Notifications.AndroidImportance.HIGH,
      },
    ).catch(error => {
      channelReady = undefined;
      throw error;
    });
  }
  return channelReady;
};

// Read from storage, not the store: the background task runs with no UI to
// have loaded the store.
const getStrings = async (): Promise<LanguageStrings> => {
  const lang = (await keyValueStore.appLanguage.get()) as Language | null;
  return (lang && getLangStrings(lang)) || getLangStrings(getDefaultLang());
};

const runPass = async ({
  transactions,
  accountIds,
}: {
  transactions: ITransaction[];
  accountIds: string[];
}): Promise<number> => {
  const previous = await keyValueStore.transactionAlertLedger.get();
  const { alerts, ledger } = detectTransactionAlerts({
    transactions,
    accountIds,
    ledger: previous,
    now: Date.now(),
  });
  // Stored before posting: a failed post loses one notification, where the
  // other order could repeat it on every pass.
  if (JSON.stringify(ledger) !== JSON.stringify(previous)) {
    await keyValueStore.transactionAlertLedger.set(ledger);
  }
  if (alerts.length === 0) return 0;

  // Without permission the ledger still advances, so turning notifications
  // on later does not replay everything that happened in between.
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return 0;

  const db = getDB();
  const [strings, wallets, accounts] = await Promise.all([
    getStrings(),
    db.wallet.getAll(),
    db.account.getAll(),
  ]);
  const contents = buildTransactionAlertContent({
    alerts,
    strings,
    wallets,
    accounts,
  });
  await ensureChannel(strings);
  for (const content of contents) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: content.title,
        body: content.body,
        data: content.data,
        sound: true,
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: TRANSACTION_CHANNEL_ID }
          : null,
    });
  }
  logger.info('Transaction notifications posted', {
    kinds: alerts.map(a => a.kind).join(','),
    posted: contents.length,
  });
  return contents.length;
};

let queue: Promise<unknown> = Promise.resolve();

/**
 * Posts a phone notification for every transaction event since the last
 * pass. Fed by the store while the app runs and by the background task while
 * it does not; passes run one at a time so both never announce the same
 * event. Resolves to the number of notifications posted.
 */
export const notifyTransactionChanges = (input: {
  transactions: ITransaction[];
  accountIds: string[];
}): Promise<number> => {
  const pass = queue
    .then(() => runPass(input))
    .catch(error => {
      logger.warn('Transaction notifications: pass failed', { error });
      return 0;
    });
  queue = pass;
  return pass;
};
