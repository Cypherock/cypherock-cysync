import {
  ICreatedAccount,
  ICreateAccountParams,
  ICreateAccountEvent,
} from '@cypherock/coin-support-interfaces';
import { IAccount } from '@cypherock/db-interfaces';

import { CardanoDerivationSchemeName } from './schemes/types';

export interface ICardanoAccountExtraData {
  /** payment key of `m/1852'/1815'/0'/0/i`, signs transactions */
  paymentPublicKey: string;
  /** stake key of `m/1852'/1815'/0'/2/0`, shared by all accounts */
  stakePublicKey: string;
  stakeAddress: string;
}

export interface ICardanoAccount extends IAccount {
  derivationScheme: CardanoDerivationSchemeName;
  extraData?: ICardanoAccountExtraData;
}

export interface ICreatedCardanoAccount extends ICreatedAccount {
  derivationScheme: CardanoDerivationSchemeName;
  extraData: ICardanoAccountExtraData;
}

export type ICreateCardanoAccountParams = ICreateAccountParams;

export interface ICreateCardanoAccountEvent extends ICreateAccountEvent {
  account?: ICreatedCardanoAccount;
}
