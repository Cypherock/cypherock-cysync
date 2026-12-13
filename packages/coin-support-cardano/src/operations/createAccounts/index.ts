import { CreateAccountDeviceEvent } from '@cypherock/coin-support-interfaces';
import {
  GetAddressesFromDevice,
  IMakeCreateAccountsObservableParams,
  makeCreateAccountsObservable,
} from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import { AccountTypeMap } from '@cypherock/db-interfaces';
import { CardanoApp, GetPublicKeysEvent } from '@cypherock/sdk-app-cardano';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { Observable } from 'rxjs';

import { derivationPathSchemes } from './schemes';
import { CardanoDerivationSchemeMap } from './schemes/types';
import {
  ICreateCardanoAccountEvent,
  ICreateCardanoAccountParams,
  ICreatedCardanoAccount,
} from './types';

import * as services from '../../services';
import {
  createApp,
  deriveBaseAddress,
  deriveStakeAddress,
  getDeviceDerivationScheme,
} from '../../utils';

const DERIVATION_PATH_LIMIT = 30;

/*
 * The device returns public keys; addresses are encoded as
 * `address|paymentPublicKey|stakePublicKey` between the discovery steps.
 */
const encodeAddressDetails = (
  address: string,
  paymentPublicKey: string,
  stakePublicKey: string,
) => `${address}|${paymentPublicKey}|${stakePublicKey}`;

const decodeAddressDetails = (encoded: string) => {
  const [address, paymentPublicKey, stakePublicKey] = encoded.split('|');
  return { address, paymentPublicKey, stakePublicKey };
};

const createAccountsEventMap: Partial<
  Record<GetPublicKeysEvent, CreateAccountDeviceEvent | undefined>
> = {
  [GetPublicKeysEvent.INIT]: CreateAccountDeviceEvent.INIT,
  [GetPublicKeysEvent.CONFIRM]: CreateAccountDeviceEvent.CONFIRMED,
  [GetPublicKeysEvent.PASSPHRASE]: CreateAccountDeviceEvent.PASSPHRASE_ENTERED,
  [GetPublicKeysEvent.PIN_CARD]: CreateAccountDeviceEvent.CARD_TAPPED,
};

const getAddressesFromDevice: GetAddressesFromDevice<
  CardanoApp
> = async params => {
  const { app, walletId, derivationPaths, observer, coinId, schemeName } =
    params;
  const { network } = cardanoCoinList[coinId];

  // asked once per scheme: the dialog moves on to syncing on `isDone`, so
  // only the last scheme reports it. Fresh events show the steps again.
  const isLastScheme = schemeName === CardanoDerivationSchemeMap.ledger;
  const events: Record<CreateAccountDeviceEvent, boolean | undefined> =
    {} as any;
  observer.next({ type: 'Device', device: { isDone: false, events } });

  const { publicKeys } = await app.getPublicKeys({
    walletId: hexToUint8Array(walletId),
    derivationPaths: derivationPaths.map(e => ({ path: e.derivationPath })),
    derivationScheme: getDeviceDerivationScheme(schemeName),
    onEvent: event => {
      const deviceEvent = createAccountsEventMap[event];
      if (deviceEvent !== undefined) {
        events[deviceEvent] = true;
      }

      observer.next({ type: 'Device', device: { isDone: false, events } });
    },
  });

  observer.next({ type: 'Device', device: { isDone: isLastScheme, events } });

  // derive addresses for the coin's network instead of relying on the
  // network the SDK was built for
  return publicKeys.payment.map((paymentPublicKey, i) => {
    const stakePublicKey = publicKeys.stake[i];
    return encodeAddressDetails(
      deriveBaseAddress(paymentPublicKey, stakePublicKey, network),
      paymentPublicKey,
      stakePublicKey,
    );
  });
};

const createAccountFromAddress: IMakeCreateAccountsObservableParams<CardanoApp>['createAccountFromAddress'] =
  async (addressDetails, params) => {
    const { address, paymentPublicKey, stakePublicKey } = decodeAddressDetails(
      addressDetails.address,
    );
    const { index, balance, txnCount, derivationPath, schemeName } =
      addressDetails;
    const { coinId, walletId } = params;

    const coin = cardanoCoinList[coinId];

    const account: ICreatedCardanoAccount = {
      name: `${coin.name} ${index + 1}`,
      xpubOrAddress: address,
      balance,
      spendableBalance: balance,
      unit: coin.units[0].abbr,
      derivationPath,
      type: AccountTypeMap.account,
      familyId: coin.family,
      assetId: coinId,
      parentAssetId: coinId,
      walletId,
      derivationScheme: schemeName as any,
      isNew: txnCount <= 0,
      extraData: {
        paymentPublicKey,
        stakePublicKey,
        stakeAddress: deriveStakeAddress(stakePublicKey, coin.network),
      },
      isHidden: false,
    };

    return account;
  };

const getBalanceAndTxnCount: IMakeCreateAccountsObservableParams<CardanoApp>['getBalanceAndTxnCount'] =
  async (encodedAddress, params) => {
    const { address } = decodeAddressDetails(encodedAddress);
    const { network } = cardanoCoinList[params.coinId];

    const [balance, history] = await Promise.all([
      services.getBalance(address, network),
      services.getTransactions({ address, network, limit: 1 }),
    ]);

    return {
      balance: balance.balance,
      txnCount: history.transactions.length,
    };
  };

export const createAccounts = (
  params: ICreateCardanoAccountParams,
): Observable<ICreateCardanoAccountEvent> =>
  makeCreateAccountsObservable<CardanoApp, ICreateCardanoAccountEvent>({
    ...params,
    createAccountFromAddress,
    getBalanceAndTxnCount,
    getAddressesFromDevice,
    createApp,
    derivationPathSchemes,
    deriveSchemesSeparately: true,
    derivationPathLimit: DERIVATION_PATH_LIMIT,
  });
