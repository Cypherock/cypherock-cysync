/* eslint-disable class-methods-use-this */
import {
  CoinSupport,
  IGetAccountHistoryParams,
  IGetCoinAllocationsParams,
  IInitializeTransactionParams,
  ISyncPriceHistoriesParams,
  ISyncPricesParams,
  IValidateAddressParams,
  IGetExplorerLink,
  ISignMessageEvent,
  IFormatAddressParams,
  IGetAccountAddressParams,
} from '@cypherock/coin-support-interfaces';
import { Observable } from 'rxjs';

import * as operations from './operations';
import {
  IBroadcastZcashTransactionParams,
  ICreateZcashAccountParams,
  IPrepareZcashTransactionParams,
  ISignZcashTransactionParams,
  ISyncZcashAccountsParams,
  IZcashReceiveParams,
} from './operations/types';
import { getAppletId } from './utils';
import { IZshieldRunner, setZshieldRunner } from './utils/zshield';

export * from './operations/types';
export {
  SHIELDED_ADDRESS,
  getAddressType,
  getRecipientKind,
  isShieldedAddress,
  MAX_MEMO_BYTES,
} from './utils';
export type { ZcashRecipientKind } from './utils';
export type { IZshieldRunner } from './utils/zshield';
export * from './errors';
export { updateLogger } from './utils/logger';

export class ZcashSupport implements CoinSupport {
  // Builds u1 sends: desktop passes one that runs in its web worker
  public static setShieldedBuilder(zshieldRunner: IZshieldRunner): void {
    setZshieldRunner(zshieldRunner);
  }

  public createAccounts(params: ICreateZcashAccountParams) {
    return operations.createAccounts(params);
  }

  public receive(params: IZcashReceiveParams) {
    return operations.receive(params);
  }

  public syncAccount(params: ISyncZcashAccountsParams) {
    return operations.syncAccount(params);
  }

  public initializeTransaction(params: IInitializeTransactionParams) {
    return operations.initializeTransaction(params);
  }

  public async prepareTransaction(params: IPrepareZcashTransactionParams) {
    return operations.prepareTransaction(params);
  }

  public signTransaction(params: ISignZcashTransactionParams) {
    return operations.signTransaction(params);
  }

  public signMessage(): Observable<ISignMessageEvent> {
    throw new Error(`Method not implemented`);
  }

  public broadcastTransaction(params: IBroadcastZcashTransactionParams) {
    return operations.broadcastTransaction(params);
  }

  public validateAddress(params: IValidateAddressParams) {
    return operations.validateAddress(params);
  }

  public syncPrices(params: ISyncPricesParams): Observable<void> {
    return operations.syncPrices(params);
  }

  public syncPriceHistories(
    params: ISyncPriceHistoriesParams,
  ): Observable<void> {
    return operations.syncPriceHistories(params);
  }

  public getCoinAllocations(params: IGetCoinAllocationsParams) {
    return operations.getCoinAllocations(params);
  }

  public getAccountHistory(params: IGetAccountHistoryParams) {
    return operations.getAccountHistory(params);
  }

  public getExplorerLink(params: IGetExplorerLink) {
    return operations.getExplorerLink(params);
  }

  public formatAddress(params: IFormatAddressParams) {
    return params.address;
  }

  public async getAccountAddress(params: IGetAccountAddressParams) {
    return (await operations.getFirstUnusedExternalAddress(params)).address;
  }

  public getAppId() {
    return getAppletId();
  }
}
