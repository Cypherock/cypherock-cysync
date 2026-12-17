import { createLoggerWithPrefix } from '@cypherock/cysync-utils';
import { SDK } from '@cypherock/sdk-core';
import { DeviceConnection as DeviceConnectionHID } from '@cypherock/sdk-hw-hid';
import { DeviceConnection as DeviceConnectionSerialPort } from '@cypherock/sdk-hw-serialport';
import {
  DeviceConnection as DeviceConnectionTCP,
  TCP_CONNECTION_TYPE,
} from '@cypherock/sdk-hw-tcp';
import {
  ConnectionTypeMap,
  IDevice,
  IDeviceConnection,
} from '@cypherock/sdk-interfaces';
import lodash from 'lodash';

import { logger as baseLogger } from './logger';

const logger = createLoggerWithPrefix(baseLogger, 'DeviceConnection');

let connectedDevice:
  | { device: IDevice; connection: IDeviceConnection }
  | undefined;

export const removeConnectedDevice = () => {
  connectedDevice = undefined;
};

export const abortAndRemoveConnectedDevice = async () => {
  try {
    logger.debug('DeviceCleanup Started');

    if (!connectedDevice) {
      logger.debug('DeviceCleanup Not required');
      return;
    }

    const isConnected = await connectedDevice.connection.isConnected();

    logger.debug('DeviceCleanup Connection status', { isConnected });
    if (!isConnected) {
      await connectedDevice.connection.destroy();
      return;
    }

    const sdk = await SDK.create(connectedDevice.connection, 0);
    await sdk.sendAbort();
    await sdk.destroy();
  } catch (error) {
    logger.debug('Error while device connection cleanup');
    logger.debug(error);
  } finally {
    if (connectedDevice) {
      try {
        await connectedDevice.connection.destroy();
        // eslint-disable-next-line no-empty
      } catch (error) {
        logger.error('Error in destroying device connection');
        logger.error(error);
      }
    }
    connectedDevice = undefined;
  }
};

export const connectDevice = async (
  device: IDevice,
  forceConnection?: boolean,
) => {
  if (!forceConnection && connectedDevice) {
    if (
      lodash.isEqual(connectedDevice.device, device) &&
      (await connectedDevice.connection.isConnected())
    ) {
      logger.info(
        'Requested device connection already exists, hence reusing it',
        { device },
      );
      return connectedDevice;
    }
  }

  await abortAndRemoveConnectedDevice();

  let connection: IDeviceConnection;

  if (device.type === ConnectionTypeMap.HID) {
    connection = await DeviceConnectionHID.connect(device);
  } else if (device.type === TCP_CONNECTION_TYPE) {
    connection = await DeviceConnectionTCP.connect(device);
  } else {
    connection = await DeviceConnectionSerialPort.connect(device);
  }

  connectedDevice = { device, connection };
  return connectedDevice;
};

export const getConnectedDevice = () => connectedDevice;
