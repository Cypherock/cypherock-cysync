import { assert } from '@cypherock/cysync-utils';
import axios from 'axios';

import { baseURL } from './common';
import {
  IBuildShieldedParams,
  IBuildShieldedResult,
  IZcashFees,
} from './types';

import { MAX_MARGINAL_FEE } from '../../utils/fee';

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
