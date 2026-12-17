import { createLoggerWithPrefix } from '@cypherock/cysync-utils';
import {
  DeviceConnection as DeviceConnectionTCP,
  TCP_CONNECTION_TYPE,
} from '@cypherock/sdk-hw-tcp';
import { IDevice } from '@cypherock/sdk-interfaces';
import { app } from 'electron';

import { config } from './config';
import { getConnectedDevice, removeConnectedDevice } from './device';
import { logger as baseLogger } from './logger';

const logger = createLoggerWithPrefix(baseLogger, 'Emulator');

const ADDRESS_ENV = 'CYSYNC_DEVICE_TCP';
const POLL_INTERVAL = 1000;

/**
 * The emulator restarts faster than the renderer looks for devices after a
 * connection change. Keep it unplugged for longer than that, so that the
 * restart is seen as a disconnection, as it would be on USB.
 */
const UNPLUG_DURATION = 2000;

let pollTimeout: NodeJS.Timeout | undefined;
let unpluggedUntil = 0;

/**
 * `scripts/prebuild.js` replaces the build version with the commit hash in all
 * CI builds, and it can't be changed from the environment. So builds made for
 * users never match this, even when they are not packaged.
 */
const isLocalBuild = () =>
  !app.isPackaged && config.BUILD_VERSION === 'DEVELOPMENT';

/**
 * Address of the X1 emulator, only for local builds. Only an emulator on the
 * same machine is allowed.
 */
const getEmulatorAddress = () => {
  const address = process.env[ADDRESS_ENV];

  if (!address || !isLocalBuild()) return undefined;

  const match = /^(?:127\.0\.0\.1|localhost):(\d{1,5})$/.exec(address);
  const port = Number(match?.[1]);

  if (!match || port < 1 || port > 65535) {
    throw new Error(
      `Invalid ${ADDRESS_ENV}: ${address}, expected 127.0.0.1:<port>`,
    );
  }

  return { host: '127.0.0.1', port };
};

export const getEmulatorDevices = async (): Promise<IDevice[]> => {
  const address = getEmulatorAddress();

  if (!address || Date.now() < unpluggedUntil) return [];

  return DeviceConnectionTCP.list(address);
};

const removeClosedConnection = async () => {
  const connected = getConnectedDevice();

  if (
    connected?.device.type === TCP_CONNECTION_TYPE &&
    !(await connected.connection.isConnected()) &&
    connected === getConnectedDevice()
  ) {
    removeConnectedDevice();
    unpluggedUntil = Date.now() + UNPLUG_DURATION;
  }
};

export const stopEmulatorListener = () => {
  if (pollTimeout) clearTimeout(pollTimeout);
  pollTimeout = undefined;
};

/**
 * There are no USB events for the emulator, so check for it periodically.
 */
export const startEmulatorListener = (onChange: () => void) => {
  stopEmulatorListener();

  const address = getEmulatorAddress();
  if (!address) return;

  logger.info('Looking for the X1 emulator', address);

  let wasAvailable = false;

  const poll = async () => {
    const currentTimeout = pollTimeout;

    try {
      await removeClosedConnection();
      const isAvailable = (await getEmulatorDevices()).length > 0;

      if (isAvailable !== wasAvailable) {
        logger.info('Emulator connection changed', { isAvailable });
        wasAvailable = isAvailable;
        onChange();
      }
    } catch (error) {
      logger.error('Error while looking for the emulator');
      logger.error(error);
    }

    // Do not continue if the listener was stopped or restarted meanwhile
    if (currentTimeout === pollTimeout) {
      pollTimeout = setTimeout(poll, POLL_INTERVAL);
    }
  };

  pollTimeout = setTimeout(poll, POLL_INTERVAL);
};
