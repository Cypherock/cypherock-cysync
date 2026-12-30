export interface IBlockbookToken {
  type: 'XPUBAddress';
  name: string;
  path: string;
  transfers: number;
  decimals: number;
  balance: string;
  totalReceived: string;
  totalSent: string;
}

export interface IBlockbookTransactionInput {
  txid: string;
  vout: number;
  sequence: number;
  n: number;
  addresses: string[];
  isAddress: boolean;
  value: string;
  hex: string;
}

export interface IBlockbookTransactionOutput {
  value: string;
  n: number;
  spent: boolean;
  hex: string;
  addresses: string[];
  isAddress: boolean;
}

export interface IBlockbookTransaction {
  txid: string;
  version: number;
  vin: IBlockbookTransactionInput[];
  vout: IBlockbookTransactionOutput[];
  blockHash: string;
  blockHeight: number;
  confirmations: number;
  blockTime: number;
  value: string;
  valueIn: string;
  fees: string;
  hex: string;
}

export interface IXpubDetails {
  page: number;
  totalPages: number;
  itemsOnPage: number;
  address: string;
  balance: string;
  totalReceived: string;
  totalSent: string;
  unconfirmedBalance: string;
  unconfirmedTxs: number;
  txs: number;
  transactions?: IBlockbookTransaction[];
  usedTokens: number;
  tokens?: IBlockbookToken[];
}

export interface ITokenItem {
  type: string;
  name: string;
  path: string;
  transfers: number;
  decimals: number;
}

export interface IDerivedAddresses {
  address: string;
  balance: string;
  totalReceived: string;
  totalSent: string;
  unconfirmedBalance: string;
  unconfirmedTxs: number;
  txs: number;
  usedTokens: number;
  tokens: ITokenItem[];
}

export interface IUtxo {
  txid: string;
  vout: number;
  value: string;
  confirmations: number;
  lockTime?: number;
  height: number;
  address: string;
  path: string;
}
