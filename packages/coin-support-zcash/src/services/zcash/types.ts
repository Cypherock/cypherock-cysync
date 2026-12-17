export interface IZcashChainInfo {
  height: number;
  // branch id the next block uses, hex
  consensusBranchId: string;
}

export interface IZcashFees {
  marginalFee: number;
  graceActions: number;
}

export interface IBuildShieldedParams {
  consensusBranchId: string;
  expiryHeight: number;
  inputs: { txid: string; vout: number; value: number; scriptPubKey: string }[];
  outputs: { value: number; scriptPubKey: string }[];
  shieldedOutputs: { address: string; value: number; memo?: string }[];
}

export interface IBuildShieldedResult {
  unsignedTransaction: string;
  txid: string;
  sighashes: string[];
  ironwoodActions: number;
  shieldedOutputs: { actionIndex: number; rseed: string }[];
}
