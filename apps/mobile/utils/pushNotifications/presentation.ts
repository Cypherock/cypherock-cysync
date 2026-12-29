import * as Notifications from 'expo-notifications';

/**
 * Show the app's own notifications while it is on screen.
 *
 * With no handler set, expo-notifications drops every notification posted
 * while the app is in the foreground, on Android and iOS alike, even though
 * `scheduleNotificationAsync` resolves as if it were shown.
 */
export const presentNotificationsInForeground = (): void => {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
};
