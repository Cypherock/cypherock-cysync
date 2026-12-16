import {
  ICreateAccountParams,
  ICreateAccountEvent,
  ICreatedAccount,
  CreateAccountDeviceEvent,
} from '@cypherock/coin-support-interfaces';
import { IAccount } from '@cypherock/db-interfaces';
import { GetXpubsEvent } from '@cypherock/sdk-app-zcash';

import { ZcashDerivationSchemeName } from './schemes/types';

export interface IZcashAccount extends IAccount {
  derivationScheme: ZcashDerivationSchemeName;
  extraData?: {
    unconfirmedBalance?: string;
  };
}

export interface ICreatedZcashAccount extends ICreatedAccount {
  derivationScheme: ZcashDerivationSchemeName;
}

export type ICreateZcashAccountParams = ICreateAccountParams;

export interface ICreateZcashAccountEvent extends ICreateAccountEvent {
  account?: ICreatedZcashAccount;
}

export const zcashToDeviceEventMap: Partial<
  Record<GetXpubsEvent, CreateAccountDeviceEvent | undefined>
> = {
  [GetXpubsEvent.INIT]: CreateAccountDeviceEvent.INIT,
  [GetXpubsEvent.CONFIRM]: CreateAccountDeviceEvent.CONFIRMED,
  [GetXpubsEvent.PASSPHRASE]: CreateAccountDeviceEvent.PASSPHRASE_ENTERED,
  [GetXpubsEvent.PIN_CARD]: CreateAccountDeviceEvent.CARD_TAPPED,
};
