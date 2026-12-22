import {
  IPreparedTransaction,
  IPreparedTransactionOutput,
} from '@cypherock/coin-support-interfaces';

import { IUtxo } from '../services';

export interface IPreparedZcashTransactionInput {
  address: string;
  block_height: number;
  confirmations: number;
  txId: string;
  value: number;
  vout: number;
  derivationPath: string;
}

export interface IPreparedZcashTransactionOutput {
  address: string;
  value: number;
  // if it is a change address
  derivationPath?: string;
}

export interface IPreparedZcashShieldedOutput {
  address: string;
  value: number;
  memo?: string;
}

// On the output, like Stellar, so private send sees and clears it
export interface IPreparedZcashTransactionUserOutput
  extends IPreparedTransactionOutput {
  // only used when the recipient is a u1 address
  memo?: string;
}

export interface IPreparedZcashTransaction extends IPreparedTransaction {
  validation: {
    outputs: boolean[];
    hasEnoughBalance: boolean;
    isValidFee: boolean;
    // true where the output amount is below the dust threshold
    isNotOverDustThreshold: boolean[];
    ownOutputAddressNotAllowed: boolean[];
    zeroAmountNotAllowed: boolean;
    isMemoTooLong: boolean;
  };
  userInputs: {
    outputs: IPreparedZcashTransactionUserOutput[];
    isSendAll: boolean;
  };
  staticData: {
    utxos: IUtxo[];
    marginalFee: number;
    graceActions: number;
    blockHeight: number;
    consensusBranchId: string;
  };
  computedData: {
    // 5: transparent recipient, 6: shielded (u1) recipient
    version: 5 | 6;
    inputs: IPreparedZcashTransactionInput[];
    // transparent outputs: the recipient (v5 only) and change
    outputs: IPreparedZcashTransactionOutput[];
    shieldedOutput?: IPreparedZcashShieldedOutput;
    fee: number;
    expiryHeight: number;
  };
}
