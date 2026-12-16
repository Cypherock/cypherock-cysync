// ZIP 317 https://zips.z.cash/zip-0317:
// fee = marginalFee * max(graceActions, logical actions).
// Logical actions here: max(transparent inputs, transparent outputs) plus
// Ironwood actions. Exact for P2PKH inputs and P2PKH/P2SH outputs.
export const getZip317Fee = (params: {
  marginalFee: number;
  graceActions: number;
  inputCount: number;
  outputCount: number;
  ironwoodActions?: number;
}) =>
  params.marginalFee *
  Math.max(
    params.graceActions,
    Math.max(params.inputCount, params.outputCount) +
      (params.ironwoodActions ?? 0),
  );

// The builder pads one Ironwood output to its 2-action minimum.
export const IRONWOOD_ACTIONS_FOR_ONE_OUTPUT = 2;

// ZIP 317 dust: transparent outputs below this are not relayed. Change this
// small is added to the fee instead.
export const DUST_THRESHOLD = 5000;

export const MAX_MEMO_BYTES = 512;

// Upper bound on the server's marginal fee: 10x the ZIP 317 default (5000).
export const MAX_MARGINAL_FEE = 50000;

// X1 Zcash app signs only for this consensus branch (NU7).
export const SUPPORTED_BRANCH_ID = '77190ad9';

export const EXPIRY_DELTA = 40;
