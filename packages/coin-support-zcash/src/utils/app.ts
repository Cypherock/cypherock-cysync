import { ZcashApp } from '@cypherock/sdk-app-zcash';
import { IDeviceConnection } from '@cypherock/sdk-interfaces';

export const createApp = (connection: IDeviceConnection) =>
  ZcashApp.create(connection);

export const getAppletId = () => ZcashApp.APPLET_ID;
