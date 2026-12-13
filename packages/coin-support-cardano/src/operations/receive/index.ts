import { IReceiveEvent } from '@cypherock/coin-support-interfaces';
import {
  makeReceiveObservable,
  IGenerateReceiveAddressParams,
  IReceiveAddressInfo,
  IGetReceiveAddressFromDevice,
  mapDerivationPath,
} from '@cypherock/coin-support-utils';
import { CardanoApp, GetPublicKeysEvent } from '@cypherock/sdk-app-cardano';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { Observable } from 'rxjs';

import {
  CardanoReceiveDeviceEvent,
  ICardanoReceiveEvent,
  ICardanoReceiveParams,
  receiveEventMap,
} from './types';

import { createApp, getDeviceDerivationScheme } from '../../utils';

/** One address per account: the receive address is the account address */
export const getExternalAddress = async (
  params: IGenerateReceiveAddressParams,
): Promise<IReceiveAddressInfo> => {
  const { xpubOrAddress, derivationPath } = params.account;

  return {
    address: xpubOrAddress,
    derivationPath,
    expectedFromDevice: xpubOrAddress,
  };
};

const getReceiveAddressFromDevice = async (
  params: IGetReceiveAddressFromDevice<CardanoApp, ICardanoReceiveEvent>,
): Promise<string> => {
  const { app, derivationPath, walletId, observer, account } = params;

  const events: Record<CardanoReceiveDeviceEvent, boolean | undefined> =
    {} as any;

  // The device shows the stake address, then the payment (base) address.
  // A mismatch with the account address means the firmware / SDK were built
  // for a different network than this coin.
  const { address } = await app.getUserVerifiedPublicKey({
    walletId: hexToUint8Array(walletId),
    derivationPath: mapDerivationPath(derivationPath),
    derivationScheme: getDeviceDerivationScheme(account.derivationScheme),
    onEvent: (event: GetPublicKeysEvent) => {
      const receiveEvent = receiveEventMap[event];
      if (receiveEvent !== undefined) events[receiveEvent] = true;
      observer.next({ type: 'Device', device: { isDone: false, events } });
    },
  });

  observer.next({ type: 'Device', device: { isDone: true, events } });
  return address.payment;
};

export const receive = (
  params: ICardanoReceiveParams,
): Observable<IReceiveEvent> =>
  makeReceiveObservable({
    ...params,
    createApp,
    generateReceiveAddress: getExternalAddress,
    getReceiveAddressFromDevice,
  });
