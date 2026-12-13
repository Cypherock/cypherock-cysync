import { CreateAccountDeviceEvent } from '@cypherock/coin-support-interfaces';
import {
  GetAddressesFromDevice,
  IMakeCreateAccountsObservableParams,
  makeCreateAccountsObservable,
} from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import { AccountTypeMap } from '@cypherock/db-interfaces';
import { CardanoApp, GetAccountXpubsEvent } from '@cypherock/sdk-app-cardano';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { Observable } from 'rxjs';

import { derivationPathSchemes } from './schemes';
import { CardanoDerivationSchemeMap } from './schemes/types';
import {
  ICreateCardanoAccountEvent,
  ICreateCardanoAccountParams,
  ICreatedCardanoAccount,
} from './types';

import {
  CardanoChain,
  createApp,
  deriveAccountPublicKey,
  deriveStakeAddress,
  getDeviceDerivationScheme,
  ICardanoXpub,
} from '../../utils';
import { fetchAccountState, sumLovelace } from '../accountState';

const DERIVATION_PATH_LIMIT = 30;

interface IAccountDetails {
  stakeAddress: string;
  accountXpub: ICardanoXpub;
  stakePublicKey: string;
}

/*
 * The discovery steps pass a single string per account, so the account keys
 * are encoded as `stakeAddress|publicKey|chainCode|stakePublicKey`.
 */
const encodeAccountDetails = (details: IAccountDetails) =>
  [
    details.stakeAddress,
    details.accountXpub.publicKey,
    details.accountXpub.chainCode,
    details.stakePublicKey,
  ].join('|');

const decodeAccountDetails = (encoded: string): IAccountDetails => {
  const [stakeAddress, publicKey, chainCode, stakePublicKey] =
    encoded.split('|');
  return {
    stakeAddress,
    accountXpub: { publicKey, chainCode },
    stakePublicKey,
  };
};

const createAccountsEventMap: Partial<
  Record<GetAccountXpubsEvent, CreateAccountDeviceEvent | undefined>
> = {
  [GetAccountXpubsEvent.INIT]: CreateAccountDeviceEvent.INIT,
  [GetAccountXpubsEvent.CONFIRM]: CreateAccountDeviceEvent.CONFIRMED,
  [GetAccountXpubsEvent.PASSPHRASE]:
    CreateAccountDeviceEvent.PASSPHRASE_ENTERED,
  [GetAccountXpubsEvent.PIN_CARD]: CreateAccountDeviceEvent.CARD_TAPPED,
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

  const { xpubs } = await app.getAccountXpubs({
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

  return xpubs.map(accountXpub => {
    const stakePublicKey = deriveAccountPublicKey(
      accountXpub,
      CardanoChain.stake,
      0,
    );
    return encodeAccountDetails({
      stakeAddress: deriveStakeAddress(stakePublicKey, network),
      accountXpub,
      stakePublicKey,
    });
  });
};

const createAccountFromAddress: IMakeCreateAccountsObservableParams<CardanoApp>['createAccountFromAddress'] =
  async (addressDetails, params) => {
    const { stakeAddress, accountXpub, stakePublicKey } = decodeAccountDetails(
      addressDetails.address,
    );
    const { index, balance, txnCount, derivationPath, schemeName } =
      addressDetails;
    const { coinId, walletId } = params;

    const coin = cardanoCoinList[coinId];

    const account: ICreatedCardanoAccount = {
      name: `${coin.name} ${index + 1}`,
      xpubOrAddress: stakeAddress,
      balance,
      // narrowed to what one transaction can spend by the next sync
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
        xpub: accountXpub,
        stakePublicKey,
        stakeAddress,
        addresses: [],
        isSingleAddress: true,
      },
      isHidden: false,
    };

    return account;
  };

const getBalanceAndTxnCount: IMakeCreateAccountsObservableParams<CardanoApp>['getBalanceAndTxnCount'] =
  async (encoded, params) => {
    const keys = decodeAccountDetails(encoded);
    const { network } = cardanoCoinList[params.coinId];

    const state = await fetchAccountState({ ...keys, network });

    return {
      balance: sumLovelace(state.utxos).toString(),
      // an account counts as used once any of its addresses is
      txnCount: state.addresses.filter(a => a.isUsed).length,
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
