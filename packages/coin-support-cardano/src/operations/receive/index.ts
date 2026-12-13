import { IReceiveEvent } from '@cypherock/coin-support-interfaces';
import {
  makeReceiveObservable,
  IGenerateReceiveAddressParams,
  IReceiveAddressInfo,
  IGetReceiveAddressFromDevice,
  mapDerivationPath,
} from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';
import { CardanoApp, GetPublicKeysEvent } from '@cypherock/sdk-app-cardano';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { Observable } from 'rxjs';

import {
  CardanoReceiveDeviceEvent,
  ICardanoReceiveEvent,
  ICardanoReceiveParams,
  receiveEventMap,
} from './types';

import {
  createApp,
  getDeviceDerivationScheme,
  getFirstExternalAddress,
  getNextReceiveAddress,
} from '../../utils';
import { fetchAccountAddresses, isSingleAddressMode } from '../accountState';
import { ICardanoAccount } from '../types';

/**
 * `a'/0/0` in single address mode, otherwise the first unused address on the
 * external chain, found from the chain so that an address used since the
 * last sync is not offered again.
 */
export const getExternalAddress = async (
  params: IGenerateReceiveAddressParams,
): Promise<IReceiveAddressInfo> => {
  const account = params.account as ICardanoAccount;
  const { extraData } = account;
  assert(
    extraData?.xpub,
    new Error('Cardano account has no xpub, it has to be added again'),
  );
  const { network } = cardanoCoinList[account.assetId];

  const addresses = await fetchAccountAddresses({
    accountXpub: extraData.xpub,
    stakePublicKey: extraData.stakePublicKey,
    stakeAddress: extraData.stakeAddress,
    network,
  });
  const next = isSingleAddressMode(extraData)
    ? getFirstExternalAddress(addresses)
    : getNextReceiveAddress(addresses);

  return {
    address: next.address,
    derivationPath: `${account.derivationPath}/${next.chain}/${next.index}`,
    expectedFromDevice: next.address,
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
