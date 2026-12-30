import { beforeEach, describe, expect, jest, test } from '@jest/globals';

const mockPost = jest.fn<any>();

jest.mock('axios', () => ({
  __esModule: true,
  default: { post: (...args: any[]) => mockPost(...args) },
}));

// eslint-disable-next-line import/first
import {
  broadcastTransactionToBlockchain,
  getBranchIdGrant,
  getChainInfo,
  getFees,
  getFirstUnusedAddress,
} from '../src/services';

const reply = (data: any) => mockPost.mockResolvedValue({ data });

describe('08. Zcash services', () => {
  beforeEach(() => {
    mockPost.mockReset();
  });

  describe('getChainInfo', () => {
    test('returns valid chain info', async () => {
      reply({ height: 3000000, consensusBranchId: '77190ad9' });
      await expect(getChainInfo()).resolves.toEqual({
        height: 3000000,
        consensusBranchId: '77190ad9',
      });
      expect(mockPost.mock.calls[0][0]).toMatch(/\/zcash\/chain\/info$/);
    });

    test.each([
      [
        'height is not an integer',
        { height: '3000000', consensusBranchId: '77190ad9' },
      ],
      ['branch id is empty', { height: 3000000, consensusBranchId: '' }],
      [
        'branch id is not a string',
        { height: 3000000, consensusBranchId: 0x77190ad9 },
      ],
      [
        'branch id is not hex',
        { height: 3000000, consensusBranchId: '77190adz' },
      ],
      [
        'branch id is not 4 bytes',
        { height: 3000000, consensusBranchId: '77190ad' },
      ],
      ['branch id is 0', { height: 3000000, consensusBranchId: '00000000' }],
    ])('rejects when %s', async (_, data) => {
      reply(data);
      await expect(getChainInfo()).rejects.toThrow(
        'Server: Invalid chain info from server',
      );
    });
  });

  describe('getFees', () => {
    test('returns valid fees', async () => {
      reply({ marginalFee: 5000, graceActions: 2 });
      await expect(getFees()).resolves.toEqual({
        marginalFee: 5000,
        graceActions: 2,
      });
    });

    test.each([
      ['fee rate is above the cap', { marginalFee: 50001, graceActions: 2 }],
      ['fee rate is 0', { marginalFee: 0, graceActions: 2 }],
      ['fee rate is not an integer', { marginalFee: 5000.5, graceActions: 2 }],
      ['grace actions is 0', { marginalFee: 5000, graceActions: 0 }],
      ['grace actions is missing', { marginalFee: 5000 }],
    ])('rejects when %s', async (_, data) => {
      reply(data);
      await expect(getFees()).rejects.toThrow(
        'Server: Invalid fees result from server',
      );
    });
  });

  describe('broadcastTransactionToBlockchain', () => {
    test('returns the hash', async () => {
      reply({ hash: 'ab'.repeat(32) });
      await expect(broadcastTransactionToBlockchain('0500')).resolves.toEqual(
        'ab'.repeat(32),
      );
      expect(mockPost.mock.calls[0][1]).toEqual({ transaction: '0500' });
    });

    test('rejects a reply without a hash', async () => {
      reply({});
      await expect(broadcastTransactionToBlockchain('0500')).rejects.toThrow(
        'Server: Invalid txn hash from server',
      );
    });

    test('passes on a server error', async () => {
      mockPost.mockRejectedValue(
        new Error('Request failed with status code 400'),
      );
      await expect(broadcastTransactionToBlockchain('0500')).rejects.toThrow(
        'Request failed with status code 400',
      );
    });
  });

  describe('getFirstUnusedAddress', () => {
    const account: any = { xpubOrAddress: 'xpub', assetId: 'zcash' };
    const token = (path: string, transfers: number) => ({
      name: path,
      path,
      transfers,
    });

    test('returns the first unused address of the chain', async () => {
      reply({
        tokens: [
          token("m/44'/133'/0'/1/0", 1),
          token("m/44'/133'/0'/0/1", 0),
          token("m/44'/133'/0'/1/1", 0),
        ],
      });
      await expect(getFirstUnusedAddress(account, 'internal')).resolves.toEqual(
        { address: "m/44'/133'/0'/1/1", derivationPath: "m/44'/133'/0'/1/1" },
      );
    });

    test('rejects when every address is used', async () => {
      reply({ tokens: [token("m/44'/133'/0'/0/0", 2)] });
      await expect(getFirstUnusedAddress(account, 'external')).rejects.toThrow(
        'No unused addresses found',
      );
    });
  });

  describe('getBranchIdGrant', () => {
    const params = {
      nonce: 'ab'.repeat(32),
      consensusBranchId: '77190ad9',
      serverKeyIndex: 3,
    };

    test('posts nonce and branch id, returns the signature', async () => {
      reply({ signature: 'cd'.repeat(64) });
      await expect(getBranchIdGrant(params)).resolves.toEqual('cd'.repeat(64));
      expect(mockPost.mock.calls[0][0]).toMatch(
        /\/zcash\/chain\/branch-id-grant$/,
      );
      expect(mockPost.mock.calls[0][1]).toEqual(params);
    });

    test.each([
      ['signature is missing', {}],
      ['signature is too short', { signature: 'cd'.repeat(63) }],
      ['signature is not hex', { signature: 'zz'.repeat(64) }],
    ])('rejects when %s', async (_, data) => {
      reply(data);
      await expect(getBranchIdGrant(params)).rejects.toThrow(
        'Server: Invalid branch id grant from server',
      );
    });

    test('passes on a server error', async () => {
      mockPost.mockRejectedValue(
        new Error('Request failed with status code 409'),
      );
      await expect(getBranchIdGrant(params)).rejects.toThrow(
        'Request failed with status code 409',
      );
    });
  });
});
