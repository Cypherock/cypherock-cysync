import { assert } from '@cypherock/cysync-utils';
import axios from 'axios';

import { baseURL } from './common';
import { IZcashChainInfo } from './types';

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
