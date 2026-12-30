import { assert } from '@cypherock/cysync-utils';
import axios from 'axios';

import { baseURL } from './common';
import { IZcashChainInfo } from './types';

export const getChainInfo = async (): Promise<IZcashChainInfo> => {
  const response = await axios.post(`${baseURL}/chain/info`);

  assert(
    Number.isInteger(response.data.height) &&
      typeof response.data.consensusBranchId === 'string' &&
      /^[0-9a-f]{8}$/i.test(response.data.consensusBranchId) &&
      // ZIP 225: the branch id is nonzero
      parseInt(response.data.consensusBranchId, 16) !== 0,
    new Error('Server: Invalid chain info from server'),
  );

  return response.data;
};

export const getBranchIdGrant = async (params: {
  nonce: string; // 64 hex, from the device
  consensusBranchId: string; // 8 hex, the id the transaction was built with
  serverKeyIndex: number; // from the device: the key it verifies the grant with
}): Promise<string> => {
  const response = await axios.post(`${baseURL}/chain/branch-id-grant`, params);

  assert(
    typeof response.data.signature === 'string' &&
      /^[0-9a-f]{128}$/i.test(response.data.signature),
    new Error('Server: Invalid branch id grant from server'),
  );

  return response.data.signature;
};
