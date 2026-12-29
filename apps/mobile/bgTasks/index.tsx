import React from 'react';
import { BackgroundSyncTask } from './backgroundSync';
import { DatabaseListener } from './dbSync';
import { NotificationSyncTask } from './notificationSync';
import { PushNotificationTask } from './pushNotifications';

export const BackgroundTasks = () => {
  return (
    <>
      <DatabaseListener />
      <NotificationSyncTask />
      <BackgroundSyncTask />
      <PushNotificationTask />
    </>
  );
};
