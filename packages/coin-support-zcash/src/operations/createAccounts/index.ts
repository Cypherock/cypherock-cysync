import { CreateAccountDeviceEvent } from '@cypherock/coin-support-interfaces';
import {
  GetAddressesFromDevice,
  IMakeCreateAccountsObservableParams,
  makeCreateAccountsObservable,
} from '@cypherock/coin-support-utils';
import { zcashCoinList } from '@cypherock/coins';
import { AccountTypeMap } from '@cypherock/db-interfaces';
import { ZcashApp } from '@cypherock/sdk-app-zcash';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { Observable } from 'rxjs';

import { derivationPathSchemes } from './schemes';
import {
  ICreateZcashAccountEvent,
  ICreateZcashAccountParams,
  zcashToDeviceEventMap,
} from './types';

import * as services from '../../services';
import { createApp } from '../../utils';

const DERIVATION_PATH_LIMIT = 30;

const getAddressesFromDevice: GetAddressesFromDevice<
  ZcashApp
> = async params => {
  const { app, walletId, derivationPaths, observer } = params;

  const events: Record<CreateAccountDeviceEvent, boolean | undefined> =
    {} as any;

  const { xpubs } = await app.getXpubs({
    walletId: hexToUint8Array(walletId),
    derivationPaths: derivationPaths.map(e => ({ path: e.derivationPath })),
    onEvent: event => {
      const deviceEvent = zcashToDeviceEventMap[event];
      if (deviceEvent !== undefined) {
        events[deviceEvent] = true;
      }

      observer.next({ type: 'Device', device: { isDone: false, events } });
    },
  });

  observer.next({ type: 'Device', device: { isDone: true, events } });

  return xpubs;
};

const createAccountFromAddress: IMakeCreateAccountsObservableParams<ZcashApp>['createAccountFromAddress'] =
  async (addressDetails, params) => {
    const coin = zcashCoinList[params.coinId];
    const name = `${coin.name} ${addressDetails.index + 1}`;

    return {
      name,
      xpubOrAddress: addressDetails.address,
      balance: addressDetails.balance,
      unit: coin.units[0].abbr,
      derivationPath: addressDetails.derivationPath,
      type: AccountTypeMap.account,
      familyId: coin.family,
      assetId: params.coinId,
      parentAssetId: params.coinId,
      walletId: params.walletId,
      derivationScheme: addressDetails.schemeName,
      isNew: addressDetails.txnCount <= 0,
      isHidden: false,
    };
  };

const getBalanceAndTxnCount = async (
  address: string,
  params: ICreateZcashAccountParams,
) => {
  const result = await services.getXpubDetails({
    xpub: address,
    coinId: params.coinId,
    page: 1,
  });

  return {
    balance: result.balance,
    txnCount: result.txs,
  };
};

export const createAccounts = (
  params: ICreateZcashAccountParams,
): Observable<ICreateZcashAccountEvent> =>
  makeCreateAccountsObservable<ZcashApp, ICreateZcashAccountEvent>({
    ...params,
    createAccountFromAddress,
    getBalanceAndTxnCount,
    getAddressesFromDevice,
    createApp,
    derivationPathSchemes,
    derivationPathLimit: DERIVATION_PATH_LIMIT,
  });
