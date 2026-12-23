export interface IZcashChainInfo {
  height: number;
  // branch id the next block uses, hex
  consensusBranchId: string;
}

export interface IZcashFees {
  marginalFee: number;
  graceActions: number;
}
