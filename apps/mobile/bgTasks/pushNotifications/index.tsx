import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { AppState } from 'react-native';

import { syncTransactionAlertsTaskRegistration } from '@/bgTasks/transactionAlertsTask';
import { keyValueStore } from '@/db/keyValueStore';
import { selectAccounts, selectTransactions, useAppSelector } from '@/store';
import logger from '@/utils/logger';
import { notifyTransactionChanges } from '@/utils/pushNotifications/notify';
import { presentNotificationsInForeground } from '@/utils/pushNotifications/presentation';

/**
 * The OS shows its permission prompt only once, so it is asked for here, the
 * first time the home tabs open after onboarding, and never again; Settings
 * has the switch for later.
 */
const askForPermissionOnce = async () => {
  if (await keyValueStore.isNotificationPermissionAsked.get()) return;
  await keyValueStore.isNotificationPermissionAsked.set(true);
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !current.canAskAgain) return;
  await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
};

/**
 * Mounted with the home tabs, so it only runs once onboarding is done. The
 * background task's registration follows the notification permission, which
 * only changes behind the app's back, so it is re-checked on every return.
 */
export const PushNotificationTask: React.FC = () => {
  const router = useRouter();
  const { transactions, isLoaded } = useAppSelector(selectTransactions);
  const { accounts, isLoaded: accountsLoaded } = useAppSelector(selectAccounts);

  useEffect(() => {
    if (!isLoaded || !accountsLoaded) return;
    void notifyTransactionChanges({
      transactions,
      accountIds: accounts.map(a => a.__id ?? ''),
    });
  }, [transactions, isLoaded, accounts, accountsLoaded]);

  useEffect(() => {
    // An event usually lands while the user is on another screen; shown in
    // the foreground, it would otherwise be dropped.
    presentNotificationsInForeground();
    askForPermissionOnce()
      .catch(error =>
        logger.warn('Notification permission request failed', { error }),
      )
      .finally(() => void syncTransactionAlertsTaskRegistration());
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void syncTransactionAlertsTaskRegistration();
    });
    return () => subscription.remove();
  }, []);

  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) {
      return;
    }
    // Handled once: the response outlives this screen and a later remount.
    Notifications.clearLastNotificationResponse();
    router.push('/notification');
  }, [response, router]);

  return null;
};
