/* Response shapes of the Cypherock server `/cardano/*` endpoints */

export interface ICardanoAsset {
  unit: string;
  quantity: string;
}

export interface ICardanoUtxo {
  txHash: string;
  outputIndex: number;
  lovelace: string;
  /** native tokens held by this UTxO (empty for ADA-only UTxOs) */
  assets: ICardanoAsset[];
}

export interface ICardanoUtxoResponse {
  utxos: ICardanoUtxo[];
  count: number;
}

export interface ICardanoBalanceResponse {
  /** total lovelace across all UTxOs */
  balance: string;
  /** lovelace in UTxOs without native tokens (spendable by the device) */
  spendableBalance: string;
  tokens: ICardanoAsset[];
}

export interface ICardanoTxIo {
  address: string;
  lovelace: string;
  assets: ICardanoAsset[];
}

export interface ICardanoHistoryTransaction {
  hash: string;
  blockHeight: number;
  /** unix seconds */
  blockTime: number;
  fee: string;
  type: 'send' | 'receive';
  /** lovelace moved, excluding the fee */
  amount: string;
  inputs: ICardanoTxIo[];
  outputs: ICardanoTxIo[];
}

export interface ICardanoHistoryResponse {
  transactions: ICardanoHistoryTransaction[];
  page: number;
  hasMore: boolean;
}

export interface ICardanoProtocolParams {
  minFeeA: string;
  minFeeB: string;
  keyDeposit: string;
  poolDeposit: string;
  maxTxSize: number;
  maxValueSize: number;
  coinsPerUtxoByte: string;
}

export interface ICardanoTip {
  slot: number;
  height: number;
  time: number;
  hash: string;
}

export interface ICardanoBroadcastResponse {
  hash: string;
}

export interface ICardanoAccountUtxo extends ICardanoUtxo {
  address: string;
  /** hex hash of the payment key or script */
  paymentCred: string;
}

export interface ICardanoAccountUtxoResponse {
  utxos: ICardanoAccountUtxo[];
  count: number;
}

export interface ICardanoAccountAddressesResponse {
  /**
   * every address that used the stake key, including empty ones. Not all of
   * them belong to the account: anyone can pair a stake key with their own
   * payment key.
   */
  addresses: string[];
}

export interface ICardanoAccountTransaction {
  hash: string;
  blockHeight: number;
  /** unix seconds */
  blockTime: number;
  fee: string;
  inputs: ICardanoTxIo[];
  outputs: ICardanoTxIo[];
}

export interface ICardanoAccountHistoryResponse {
  transactions: ICardanoAccountTransaction[];
  page: number;
  hasMore: boolean;
}
