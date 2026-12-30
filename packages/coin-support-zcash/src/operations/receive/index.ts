import {
  IReceiveEvent,
  ReceiveDeviceEvent,
} from '@cypherock/coin-support-interfaces';
import {
  makeReceiveObservable,
  mapDerivationPath,
  IGenerateReceiveAddressParams,
  IReceiveAddressInfo,
  IGetReceiveAddressFromDevice,
} from '@cypherock/coin-support-utils';
import { ZcashApp } from '@cypherock/sdk-app-zcash';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { hexToBytes } from '@noble/hashes/utils';
import { Observable } from 'rxjs';

import { IZcashReceiveEvent, IZcashReceiveParams, statusMap } from './types';

import { getFirstUnusedAddress } from '../../services';
import { createApp, publicKeyToAddress } from '../../utils';

export const getFirstUnusedExternalAddress = async (
  params: IGenerateReceiveAddressParams,
): Promise<IReceiveAddressInfo> => {
  const unusedAddress = await getFirstUnusedAddress(params.account, 'external');

  return {
    ...unusedAddress,
    expectedFromDevice: unusedAddress.address,
  };
};

const getReceiveAddressFromDevice = async (
  params: IGetReceiveAddressFromDevice<ZcashApp, IZcashReceiveEvent>,
) => {
  const { app, derivationPath, walletId, observer } = params;

  const events: Record<ReceiveDeviceEvent, boolean | undefined> = {} as any;

  // The device returns the public key, not the address
  const { publicKey } = await app.getPublicKey({
    walletId: hexToUint8Array(walletId),
    derivationPath: mapDerivationPath(derivationPath),
    onEvent: event => {
      const receiveEvent = statusMap[event];
      if (receiveEvent !== undefined) events[receiveEvent] = true;
      observer.next({ type: 'Device', device: { isDone: false, events } });
    },
  });

  observer.next({ type: 'Device', device: { isDone: true, events } });

  return publicKeyToAddress(hexToBytes(publicKey));
};

export const receive = (
  params: IZcashReceiveParams,
): Observable<IReceiveEvent> =>
  makeReceiveObservable({
    ...params,
    createApp,
    generateReceiveAddress: getFirstUnusedExternalAddress,
    getReceiveAddressFromDevice,
  });
