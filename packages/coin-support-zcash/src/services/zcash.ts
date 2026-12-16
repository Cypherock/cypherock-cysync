import { assert } from '@cypherock/cysync-utils';
import axios from 'axios';

import { config } from '../config';
import { MAX_MARGINAL_FEE } from '../zcash';

const baseURL = `${config.API_CYPHEROCK}/zcash`;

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

export const getChainInfo = async (): Promise<IZcashChainInfo> => {
  const response = await axios.post(`${baseURL}/chain/info`);

  assert(
    Number.isInteger(response.data.height) &&
      typeof response.data.consensusBranchId === 'string' &&
      response.data.consensusBranchId.length > 0,
    new Error('Server: Invalid chain info from server'),
  );

  return response.data;
};

export const getFees = async (): Promise<IZcashFees> => {
  const response = await axios.post(`${baseURL}/transaction/fees`);

  assert(
    Number.isInteger(response.data.marginalFee) &&
      response.data.marginalFee > 0 &&
      response.data.marginalFee <= MAX_MARGINAL_FEE &&
      Number.isInteger(response.data.graceActions) &&
      response.data.graceActions > 0,
    new Error('Server: Invalid fees result from server'),
  );

  return response.data;
};

export const buildShieldedTransaction = async (
  params: IBuildShieldedParams,
): Promise<IBuildShieldedResult> => {
  const response = await axios.post(
    `${baseURL}/transaction/build-shielded`,
    params,
  );

  return response.data;
};

export const broadcastTransactionToBlockchain = async (
  transaction: string,
): Promise<string> => {
  const response = await axios.post(`${baseURL}/transaction/broadcast`, {
    transaction,
  });

  assert(response.data.hash, new Error('Server: Invalid txn hash from server'));

  return response.data.hash;
};
