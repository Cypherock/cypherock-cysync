import { CardanoApp } from '@cypherock/sdk-app-cardano';
import { IDeviceConnection } from '@cypherock/sdk-interfaces';

export const createApp = (connection: IDeviceConnection) =>
  CardanoApp.create(connection);

export const getAppletId = () => CardanoApp.APPLET_ID;
