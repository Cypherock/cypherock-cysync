import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { account, T1_0_0, T1_1_0, T1_OTHER, U1 } from './__helpers__';

const mockBroadcast = jest.fn<any>();
const mockGetDerivedAddresses = jest.fn<any>();

jest.mock('../src/services', () => ({
  ...(jest.requireActual('../src/services') as object),
  broadcastTransactionToBlockchain: (hex: string) => mockBroadcast(hex),
  getDerivedAddresses: (params: any) => mockGetDerivedAddresses(params),
}));

// eslint-disable-next-line import/first
import { IPreparedZcashTransaction, ZcashSupport } from '../src';

const HASH = 'ab'.repeat(32);
const support = new ZcashSupport();

const insertMock = jest.fn<any>(async (txn: any) => txn);
const db: any = {
  account: { getOne: async () => account },
  transaction: {
    getOne: async () => undefined,
    insert: (txn: any) => insertMock(txn),
  },
};

const preparedTxn = (shielded: boolean): IPreparedZcashTransaction =>
  ({
    accountId: account.__id,
    userInputs: {
      outputs: [{ address: '', amount: '10000' }],
      isSendAll: false,
    },
    computedData: {
      version: shielded ? 6 : 5,
      fee: 3000,
      expiryHeight: 100,
      inputs: [{ address: T1_0_0, value: 500000 }],
      outputs: [
        ...(shielded ? [] : [{ address: T1_OTHER, value: 10000 }]),
        { address: T1_1_0, value: 487000 },
      ],
      ...(shielded ? { shieldedOutput: { address: U1, value: 10000 } } : {}),
    },
  } as any);

const broadcast = (shielded: boolean) =>
  support.broadcastTransaction({
    db,
    signedTransaction: '05000080',
    transaction: preparedTxn(shielded),
  });

describe('07. Broadcast Transaction', () => {
  beforeEach(() => {
    insertMock.mockClear();
    mockBroadcast.mockReset();
    mockBroadcast.mockResolvedValue(HASH);
    mockGetDerivedAddresses.mockResolvedValue({
      tokens: [{ name: T1_0_0 }, { name: T1_1_0 }],
    });
  });

  test('stores a pending send to a transparent address', async () => {
    const txn: any = await broadcast(false);
    expect(mockBroadcast).toHaveBeenCalledWith('05000080');
    expect(txn).toMatchObject({
      hash: HASH,
      fees: '3000',
      amount: '10000',
      status: 'pending',
      type: 'send',
      confirmations: 0,
    });
    expect(txn.outputs).toEqual([
      { address: T1_OTHER, amount: '10000', isMine: false },
      { address: T1_1_0, amount: '487000', isMine: true },
    ]);
  });

  test('stores the u1 recipient of a shielded send', async () => {
    const txn: any = await broadcast(true);
    expect(txn.amount).toEqual('10000');
    expect(txn.outputs[0]).toEqual({
      address: U1,
      amount: '10000',
      isMine: false,
    });
  });

  test('passes on a broadcast error and stores nothing', async () => {
    mockBroadcast.mockRejectedValue(new Error('Server: Invalid txn hash'));
    await expect(broadcast(false)).rejects.toThrow('Server: Invalid txn hash');
    expect(insertMock).not.toHaveBeenCalled();
  });
});
