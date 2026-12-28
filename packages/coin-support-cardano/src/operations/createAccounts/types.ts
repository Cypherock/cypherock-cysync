import {
  ICreatedAccount,
  ICreateAccountParams,
  ICreateAccountEvent,
} from '@cypherock/coin-support-interfaces';
import { IAccount } from '@cypherock/db-interfaces';

import { CardanoDerivationSchemeName } from './schemes/types';

import { ICardanoAccountAddress, ICardanoXpub } from '../../utils';

export interface ICardanoAccountExtraData {
  /** extended public key of the account `m/1852'/1815'/i'` */
  xpub: ICardanoXpub;
  /** stake key of `m/1852'/1815'/i'/2/0` */
  stakePublicKey: string;
  stakeAddress: string;
  /** addresses found on the external and internal chains at the last sync */
  addresses: ICardanoAccountAddress[];
  /**
   * receive on and send change to `m/1852'/1815'/i'/0/0` only. Missing means
   * on, the default.
   */
  isSingleAddress?: boolean;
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
