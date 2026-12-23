/** Runs zshield (request and result JSON documented in native/zshield/src/lib.rs). */
export interface IZshieldRunner {
  build: (request: string) => Promise<string>;
  warmUp: () => Promise<void>;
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
