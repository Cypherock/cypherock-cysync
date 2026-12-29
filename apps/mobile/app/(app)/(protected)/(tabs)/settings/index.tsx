import {
  AboutIcon,
  AppSettingsIcon,
  Card,
  GeneralSettingsIcon,
  InteractiveItem,
  ScreenContainer,
  Seperator,
  CurrencyIcon,
} from '@/components/ui';
import Entypo from '@expo/vector-icons/Entypo';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { useAppSelector } from '@/store';
import { selectLanguage } from '@/store/lang';
import { syncTransactionAlertsTaskRegistration } from '@/bgTasks/transactionAlertsTask';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';

type PushPermission = 'on' | 'off' | 'blocked';

const readPermission = async (): Promise<PushPermission> => {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'on';
  return current.canAskAgain ? 'off' : 'blocked';
};

/**
 * The OS owns the notification permission, so the row shows its real state:
 * it asks while it still can, and otherwise opens the phone's settings (an
 * app cannot revoke its own permission).
 */
const usePushPermission = () => {
  const [permission, setPermission] = useState<PushPermission>();

  const refresh = useCallback(() => {
    readPermission()
      .then(setPermission)
      .catch(() => setPermission('off'));
  }, []);

  useFocusEffect(refresh);

  // Coming back from the phone's settings is the only way the permission
  // changes behind the app's back.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const toggle = async () => {
    if (permission === undefined) return;
    if (permission !== 'off') {
      await Linking.openSettings();
      return;
    }
    try {
      await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: true, allowSound: true },
      });
    } finally {
      refresh();
      void syncTransactionAlertsTaskRegistration();
    }
  };

  return { permission, toggle };
};

export default function Settings() {
  const { strings } = useAppSelector(selectLanguage);
  const settingsStrings = strings.settings.settings;
  const { permission, toggle } = usePushPermission();

  return (
    <ScreenContainer>
      <Card
        style={{
          marginVertical: 12,
          marginHorizontal: 16,
          paddingVertical: 0,
          paddingHorizontal: 0,
        }}
      >
        <InteractiveItem
          leftIcon={
            <GeneralSettingsIcon
              width={14}
              height={14}
              style={{ marginRight: 8 }}
            />
          }
          text={settingsStrings.displayLanguage}
          rightIcon={
            <Entypo name="chevron-small-right" size={16} color="white" />
          }
          onPress={() => router.push('/settings/language')}
        />
        <Seperator />
        <InteractiveItem
          leftIcon={
            <CurrencyIcon width={14} height={14} style={{ marginRight: 8 }} />
          }
          text={strings.settings.preferredCurrency.title}
          rightIcon={
            <Entypo name="chevron-small-right" size={16} color="white" />
          }
          onPress={() => router.push('/settings/currency')}
        />
        <Seperator />
        <InteractiveItem
          leftIcon={
            <AppSettingsIcon
              width={14}
              height={14}
              style={{ marginRight: 8 }}
            />
          }
          text={settingsStrings.password}
          rightIcon={
            <Entypo name="chevron-small-right" size={16} color="white" />
          }
          onPress={() => router.push('/settings/app')}
        />
        <Seperator />
        <InteractiveItem
          leftIcon={
            <Ionicons
              name="notifications-outline"
              size={14}
              color="white"
              style={{ marginRight: 8 }}
            />
          }
          text={settingsStrings.pushNotifications}
          rightText={
            permission === undefined
              ? undefined
              : permission === 'on'
                ? strings.settings.pushNotifications.on
                : strings.settings.pushNotifications.off
          }
          disabled={permission === undefined}
          onPress={toggle}
        />
        <Seperator />
        <InteractiveItem
          leftIcon={
            <AboutIcon width={14} height={14} style={{ marginRight: 8 }} />
          }
          text={settingsStrings.about}
          rightIcon={
            <Entypo name="chevron-small-right" size={16} color="white" />
          }
          onPress={() => router.push('/settings/about')}
        />
      </Card>
    </ScreenContainer>
  );
}
