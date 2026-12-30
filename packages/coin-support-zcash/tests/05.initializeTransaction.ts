import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { account, db } from './__helpers__';

const mockGetFees = jest.fn<any>();
const mockGetChainInfo = jest.fn<any>();
const mockGetUtxos = jest.fn<any>();

jest.mock('../src/services', () => ({
  ...(jest.requireActual('../src/services') as object),
  getFees: () => mockGetFees(),
  getChainInfo: () => mockGetChainInfo(),
  getUtxos: (params: any) => mockGetUtxos(params),
}));

// eslint-disable-next-line import/first
import { ZcashSupport } from '../src';

const support = new ZcashSupport();
const initialize = () =>
  support.initializeTransaction({ db, accountId: account.__id });

const utxos = [{ txid: '00'.repeat(32), vout: 0, value: '5000' }];

describe('05. Initialize Transaction', () => {
  beforeEach(() => {
    mockGetFees.mockResolvedValue({ marginalFee: 5000, graceActions: 2 });
    mockGetChainInfo.mockResolvedValue({
      height: 3000000,
      consensusBranchId: '77190ad9',
    });
    mockGetUtxos.mockResolvedValue(utxos);
  });

  test('loads fees, chain info and coins', async () => {
    const txn = await initialize();
    expect(txn.staticData).toEqual({
      utxos,
      marginalFee: 5000,
      graceActions: 2,
      blockHeight: 3000000,
      consensusBranchId: '77190ad9',
    });
    expect(mockGetUtxos).toHaveBeenCalledWith({
      xpub: account.xpubOrAddress,
      coinId: 'zcash',
    });
  });

  test('accepts the branch id in upper case', async () => {
    mockGetChainInfo.mockResolvedValue({
      height: 3000000,
      consensusBranchId: '77190AD9',
    });
    const txn = await initialize();
    expect(txn.staticData.consensusBranchId).toEqual('77190ad9');
  });

  test('takes any branch id from the server, no fixed one', async () => {
    mockGetChainInfo.mockResolvedValue({
      height: 3000000,
      consensusBranchId: 'c2d6d0b4',
    });
    const txn = await initialize();
    expect(txn.staticData.consensusBranchId).toEqual('c2d6d0b4');
  });

  test('passes on a server error', async () => {
    mockGetFees.mockRejectedValue(new Error('Server: Invalid fees result'));
    await expect(initialize()).rejects.toThrow('Server: Invalid fees result');
  });
});
