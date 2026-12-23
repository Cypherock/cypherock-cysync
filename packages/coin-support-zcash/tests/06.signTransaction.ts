import { readFileSync } from 'fs';

import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { lastValueFrom } from 'rxjs';

import v6Signatures from './__fixtures__/v6Signatures.json';
import v6Unsigned from './__fixtures__/v6Unsigned.json';
import {
  account,
  changeAddressMock,
  createTxn,
  db,
  T1_OTHER,
  U1,
} from './__helpers__';

const mockBuildShielded = jest.fn<any>();
const mockSignTxn = jest.fn<any>();
const mockBranchIdGrant = jest.fn<any>();
// The fixture's test wallet xpub is not stored: return its 0/0 key instead
const mockKey: { publicKey?: Uint8Array } = {};

jest.mock('../src/services', () => ({
  ...(jest.requireActual('../src/services') as object),
  getFirstUnusedAddress: () => changeAddressMock(),
  getBranchIdGrant: (params: any) => mockBranchIdGrant(params),
}));

jest.mock('../src/utils/zshield', () => ({
  ...(jest.requireActual('../src/utils/zshield') as object),
  buildShieldedTransaction: (params: any) => mockBuildShielded(params),
}));

jest.mock('../src/utils/app', () => ({
  createApp: async () => ({
    signTxn: (params: any) => mockSignTxn(params),
    abort: async () => undefined,
  }),
  getAppletId: () => 28,
}));

// Wraps getTxid so a test can make it return something else once
jest.mock('../src/utils/transaction', () => {
  const actual = jest.requireActual('../src/utils/transaction') as any;
  return { ...actual, getTxid: jest.fn(actual.getTxid) };
});

jest.mock('@scure/bip32', () => ({
  HDKey: {
    fromExtendedKey: () => {
      const node: any = {
        deriveChild: () => node,
        get publicKey() {
          return mockKey.publicKey;
        },
      };
      return node;
    },
  },
}));

// eslint-disable-next-line import/first
import { IPreparedZcashTransaction, ZcashSupport } from '../src';
// eslint-disable-next-line import/first
import { getTxid, parseTransaction } from '../src/utils/transaction';

const TEST_PUBKEY = Buffer.from(v6Signatures[0].pubkey, 'hex');
// secp256k1 generator point: a valid key that is not the account's
const OTHER_PUBKEY = Buffer.from(
  '0279be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798',
  'hex',
);

const support = new ZcashSupport();
const prepare = (txn: IPreparedZcashTransaction) =>
  support.prepareTransaction({ accountId: account.__id, db, txn });
const sign = async (transaction: IPreparedZcashTransaction) =>
  lastValueFrom(
    support.signTransaction({
      db,
      connection: {} as any,
      transaction,
      account,
    }),
  );

const builderResult = () => ({
  unsignedTransaction: v6Unsigned.unsigned_tx,
  txid: v6Unsigned.txid,
  sighashes: [v6Unsigned.inputs[0].sighash],
  ironwoodActions: 2,
  shieldedOutputs: [
    {
      actionIndex: v6Unsigned.shielded.action_index,
      rseed: v6Unsigned.shielded.rseed,
    },
  ],
});

// Replace one byte of the builder's transaction (offsets in bytes)
const patchByte = (hex: string, offset: number, byte: string) =>
  hex.slice(0, offset * 2) + byte + hex.slice(offset * 2 + 2);

const shieldedTxn = () =>
  prepare(createTxn([{ address: U1, amount: '10000' }]));

const expectBuildFailed = async (
  txn: IPreparedZcashTransaction,
  reason: string,
) => {
  await expect(sign(txn)).rejects.toMatchObject({
    isZcashError: true,
    code: 'ZCASH_SHIELDED_BUILD_FAILED',
    message: expect.stringContaining(reason),
  });
  expect(mockSignTxn).not.toHaveBeenCalled();
};

describe('06. Sign Transaction', () => {
  beforeEach(() => {
    mockBuildShielded.mockReset();
    mockSignTxn.mockReset();
    mockBranchIdGrant.mockReset();
    mockKey.publicKey = TEST_PUBKEY;
  });

  describe('v6 (to a shielded address)', () => {
    test('gives the broadcast hex of 129800a3', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue(builderResult());
      mockSignTxn.mockResolvedValue({
        signatures: [v6Signatures[0].signature],
      });

      const event: any = await sign(txn);

      const signed = readFileSync(
        `${__dirname}/__fixtures__/v6Signed.hex`,
        'utf8',
      ).trim();
      expect(event.transaction).toEqual(signed);

      expect(mockBuildShielded.mock.calls[0][0]).toEqual({
        consensusBranchId: '77190ad9',
        expiryHeight: v6Unsigned.expiry_height,
        inputs: [
          {
            txid: v6Unsigned.inputs[0].txid,
            vout: 0,
            value: 500000,
            scriptPubKey: v6Unsigned.inputs[0].script_pubkey,
          },
        ],
        outputs: [
          { value: 487000, scriptPubKey: v6Unsigned.outputs[0].script_pubkey },
        ],
        shieldedOutputs: [{ address: U1, value: 10000 }],
      });

      const sdkTxn = (mockSignTxn.mock.calls[0][0] as any).txn;
      expect(sdkTxn.version).toEqual(6);
      expect(sdkTxn.consensusBranchId).toEqual(0x77190ad9);
      expect(sdkTxn.inputs[0]).toMatchObject({
        changeIndex: 0,
        addressIndex: 0,
      });
      expect(sdkTxn.outputs[0]).toMatchObject({
        isChange: true,
        changesIndex: 0,
      });
      expect(sdkTxn.shieldedOutputs).toEqual([
        {
          address: U1,
          value: '10000',
          rseed: v6Unsigned.shielded.rseed,
          actionIndex: v6Unsigned.shielded.action_index,
        },
      ]);
      expect(sdkTxn.ironwoodBundle).toEqual(v6Unsigned.ironwood_bundle);
    });

    test('sends the memo to the builder', async () => {
      const txn = await prepare(
        createTxn([{ address: U1, amount: '10000', memo: 'hello' }]),
      );
      mockBuildShielded.mockResolvedValue(builderResult());
      mockSignTxn.mockResolvedValue({
        signatures: [v6Signatures[0].signature],
      });

      await sign(txn);

      expect(
        (mockBuildShielded.mock.calls[0][0] as any).shieldedOutputs,
      ).toEqual([{ address: U1, value: 10000, memo: 'hello' }]);
    });
  });

  describe('rejects a builder result that does not match', () => {
    test('builder error', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockRejectedValue(
        new Error('unified address has no Orchard/Ironwood receiver'),
      );
      await expectBuildFailed(
        txn,
        'unified address has no Orchard/Ironwood receiver',
      );
    });

    test('header (lock time changed)', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        unsignedTransaction: patchByte(v6Unsigned.unsigned_tx, 12, '01'),
      });
      await expectBuildFailed(txn, 'mismatch (header)');
    });

    test('inputs (vout changed)', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        unsignedTransaction: patchByte(v6Unsigned.unsigned_tx, 53, '01'),
      });
      await expectBuildFailed(txn, 'mismatch (inputs)');
    });

    test('transparent outputs (change value changed)', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        unsignedTransaction: patchByte(v6Unsigned.unsigned_tx, 63, '00'),
      });
      await expectBuildFailed(txn, 'mismatch (transparent outputs)');
    });

    test('shielded amount', async () => {
      const txn = await shieldedTxn();
      // same transparent outputs, but we asked for a different shielded value
      (txn.computedData.shieldedOutput as any).value = 20000;
      mockBuildShielded.mockResolvedValue(builderResult());
      await expectBuildFailed(txn, 'mismatch (shielded amount)');
    });

    test('action count', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        ironwoodActions: 3,
      });
      await expectBuildFailed(txn, 'mismatch (action count)');
    });

    test('txid', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        txid: '00'.repeat(32),
      });
      await expectBuildFailed(txn, 'mismatch (txid)');
    });

    test('sighash', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        sighashes: ['00'.repeat(32)],
      });
      await expectBuildFailed(txn, 'mismatch (sighash)');
    });

    test('number of shielded outputs', async () => {
      const txn = await shieldedTxn();
      mockBuildShielded.mockResolvedValue({
        ...builderResult(),
        shieldedOutputs: [],
      });
      await expectBuildFailed(txn, 'mismatch (shielded outputs)');
    });

    test('v6 transaction with no shielded output', async () => {
      const txn = await shieldedTxn();
      delete txn.computedData.shieldedOutput;
      await expectBuildFailed(txn, 'Shielded output is missing');
      expect(mockBuildShielded).not.toHaveBeenCalled();
    });
  });

  describe('v5 (transparent only)', () => {
    test('signs without the builder and keeps the txid', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      mockSignTxn.mockResolvedValue({
        signatures: [v6Signatures[0].signature],
      });

      const event: any = await sign(txn);

      expect(mockBuildShielded).not.toHaveBeenCalled();
      const sdkTxn = (mockSignTxn.mock.calls[0][0] as any).txn;
      expect(sdkTxn.version).toEqual(5);
      expect(sdkTxn.shieldedOutputs).toBeUndefined();
      expect(sdkTxn.ironwoodBundle).toBeUndefined();
      expect(sdkTxn.outputs).toEqual([
        expect.objectContaining({ value: '10000', isChange: false }),
        expect.objectContaining({
          value: '488000',
          isChange: true,
          changesIndex: 0,
        }),
      ]);

      const scripts = txn.computedData.inputs.map(() => new Uint8Array(0));
      const signed = parseTransaction(
        Buffer.from(event.transaction, 'hex'),
        txn.computedData.inputs.map(input => input.value),
        scripts,
      );
      expect(signed.version).toEqual(5);
      // scriptSig = push(DER signature || SIGHASH_ALL) push(compressed pubkey)
      const sig = Buffer.from(v6Signatures[0].signature, 'hex');
      expect(Buffer.from(signed.inputs[0].scriptSig).toString('hex')).toEqual(
        Buffer.concat([
          Buffer.from([sig.length + 1]),
          sig,
          Buffer.from([0x01, TEST_PUBKEY.length]),
          TEST_PUBKEY,
        ]).toString('hex'),
      );
    });
  });

  describe('signature assembly', () => {
    test('input address that is not this account', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      mockKey.publicKey = OTHER_PUBKEY;
      await expect(sign(txn)).rejects.toThrow(
        'Input address does not belong to this account',
      );
      expect(mockSignTxn).not.toHaveBeenCalled();
    });

    test('input public key cannot be derived', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      mockKey.publicKey = undefined;
      await expect(sign(txn)).rejects.toThrow(
        'Could not derive input public key',
      );
      expect(mockSignTxn).not.toHaveBeenCalled();
    });

    test('device returns the wrong number of signatures', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      mockSignTxn.mockResolvedValue({ signatures: [] });
      await expect(sign(txn)).rejects.toThrow(
        'Device returned the wrong number of signatures',
      );
    });

    test('device error is passed on', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      mockSignTxn.mockRejectedValue(new Error('Rejected by user'));
      await expect(sign(txn)).rejects.toThrow('Rejected by user');
    });

    test('txid changes on signing', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      mockSignTxn.mockResolvedValue({
        signatures: [v6Signatures[0].signature],
      });
      (getTxid as jest.Mock<any>).mockImplementationOnce(() => 'ff'.repeat(32));
      await expect(sign(txn)).rejects.toThrow(
        'Transaction id changed on signing',
      );
    });
  });

  describe('branch id grant', () => {
    const NONCE = new Uint8Array(32).fill(0xab);
    const KEY_INDEX = 3;
    const GRANT = 'cd'.repeat(64);
    // Device flow: the SDK asks for the grant with the nonce, then signs
    const signWithGrant = () =>
      mockSignTxn.mockImplementation(async (params: any) => {
        const grant = await params.getBranchIdSignature(NONCE, KEY_INDEX);
        return { grant, signatures: [v6Signatures[0].signature] };
      });
    const transparentTxn = () =>
      prepare(createTxn([{ address: T1_OTHER, amount: '10000' }]));

    test('asks the server to sign the nonce with the prepared branch id', async () => {
      const txn = await transparentTxn();
      txn.staticData.consensusBranchId = 'c2d6d0b4';
      mockBranchIdGrant.mockResolvedValue(GRANT);
      signWithGrant();

      await sign(txn);

      expect(mockBranchIdGrant).toHaveBeenCalledTimes(1);
      expect(mockBranchIdGrant).toHaveBeenCalledWith({
        nonce: 'ab'.repeat(32),
        consensusBranchId: 'c2d6d0b4',
        serverKeyIndex: KEY_INDEX,
      });
      const { grant } = await (mockSignTxn.mock.results[0]
        .value as Promise<any>);
      expect(Buffer.from(grant).toString('hex')).toEqual(GRANT);
      expect(grant).toHaveLength(64);
    });

    test('a 409 from the server means the network upgraded', async () => {
      const txn = await transparentTxn();
      mockBranchIdGrant.mockRejectedValue(
        Object.assign(new Error('Request failed with status code 409'), {
          response: { status: 409 },
        }),
      );
      signWithGrant();

      await expect(sign(txn)).rejects.toMatchObject({
        isZcashError: true,
        code: 'ZCASH_NETWORK_UPGRADED',
      });
    });

    test('other server errors are passed on', async () => {
      const txn = await transparentTxn();
      mockBranchIdGrant.mockRejectedValue(
        Object.assign(new Error('Request failed with status code 500'), {
          response: { status: 500 },
        }),
      );
      signWithGrant();

      await expect(sign(txn)).rejects.toThrow(
        'Request failed with status code 500',
      );
    });
  });
});
