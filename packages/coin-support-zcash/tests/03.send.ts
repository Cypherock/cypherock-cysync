import { readFileSync } from 'fs';

import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { lastValueFrom } from 'rxjs';

import v6Signatures from './__fixtures__/v6Signatures.json';
import v6Unsigned from './__fixtures__/v6Unsigned.json';

const T1_0_0 = 't1PYBGVtM6pg6hRYKQiWMwiqnfiCMYHRJaT';
const T1_1_0 = 't1YWW9HRCEv1hKmxPXz3VP2wp1UPbsMA2XS';
const T1_OTHER = 't3JZe8uVCra9T1mot8DC99s7GVsDKFy2Xa2';
const U1 = v6Unsigned.shielded.address;

const mockBuildShielded = jest.fn<any>();
const mockSignTxn = jest.fn<any>();

jest.mock('../src/services', () => ({
  ...(jest.requireActual('../src/services') as object),
  getFirstUnusedAddress: async () => ({
    address: T1_1_0,
    derivationPath: "m/44'/133'/0'/1/0",
  }),
  buildShieldedTransaction: (params: any) => mockBuildShielded(params),
}));

jest.mock('../src/utils/app', () => ({
  createApp: async () => ({
    signTxn: (params: any) => mockSignTxn(params),
    abort: async () => undefined,
  }),
  getAppletId: () => 28,
}));

// The fixture's test wallet xpub is not stored: return its 0/0 key instead
jest.mock('@scure/bip32', () => ({
  HDKey: {
    fromExtendedKey: () => {
      const node: any = {
        deriveChild: () => node,
        publicKey: Buffer.from(v6Signatures[0].pubkey, 'hex'),
      };
      return node;
    },
  },
}));

// eslint-disable-next-line import/first
import { IPreparedZcashTransaction, ZcashSupport } from '../src';

const account: any = {
  __id: 'account-1',
  walletId: '00'.repeat(32),
  assetId: 'zcash',
  parentAssetId: 'zcash',
  familyId: 'zcash',
  derivationPath: "m/44'/133'/0'",
  // a valid xpub (bip32 test vector); only its version bytes are read
  xpubOrAddress:
    'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8',
  type: 'account',
};
const db: any = { account: { getOne: async () => account } };

const BLOCK_HEIGHT = v6Unsigned.expiry_height - 40;

const createTxn = (
  outputs: { address: string; amount: string }[],
  extra: { isSendAll?: boolean; memo?: string; utxoValues?: number[] } = {},
): IPreparedZcashTransaction => ({
  accountId: account.__id,
  validation: {} as any,
  userInputs: {
    outputs,
    isSendAll: Boolean(extra.isSendAll),
    memo: extra.memo,
  },
  staticData: {
    utxos: (extra.utxoValues ?? [500000]).map((value, i) => ({
      txid: i === 0 ? v6Unsigned.inputs[0].txid : `${i}`.padStart(64, '0'),
      vout: 0,
      value: value.toString(),
      confirmations: 10,
      height: BLOCK_HEIGHT - 10,
      address: T1_0_0,
      path: `m/44'/133'/0'/0/0`,
    })),
    marginalFee: 1000,
    graceActions: 2,
    blockHeight: BLOCK_HEIGHT,
    consensusBranchId: '77190ad9',
  },
  computedData: {} as any,
});

const support = new ZcashSupport();
const prepare = (txn: IPreparedZcashTransaction) =>
  support.prepareTransaction({ accountId: account.__id, db, txn });

describe('03. Send', () => {
  beforeEach(() => {
    mockBuildShielded.mockReset();
    mockSignTxn.mockReset();
  });

  describe('prepareTransaction', () => {
    test('transparent send with change', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }]),
      );
      expect(txn.validation.hasEnoughBalance).toBe(true);
      expect(txn.validation.outputs).toEqual([true]);
      expect(txn.computedData.version).toEqual(5);
      expect(txn.computedData.fee).toEqual(2000);
      expect(txn.computedData.outputs).toEqual([
        { address: T1_OTHER, value: 10000 },
        { address: T1_1_0, value: 488000, derivationPath: "m/44'/133'/0'/1/0" },
      ]);
    });

    test('shielded send matches the mainnet transaction', async () => {
      const txn = await prepare(createTxn([{ address: U1, amount: '10000' }]));
      expect(txn.computedData.version).toEqual(6);
      expect(txn.computedData.fee).toEqual(v6Unsigned.fee);
      expect(txn.computedData.shieldedOutput).toEqual({
        address: U1,
        value: 10000,
        memo: undefined,
      });
      expect(txn.computedData.outputs).toEqual([
        {
          address: T1_1_0,
          value: v6Unsigned.outputs[0].value,
          derivationPath: "m/44'/133'/0'/1/0",
        },
      ]);
      expect(txn.computedData.expiryHeight).toEqual(v6Unsigned.expiry_height);
    });

    test('dust change goes to the fee', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '495000' }]),
      );
      expect(txn.computedData.outputs).toHaveLength(1);
      expect(txn.computedData.fee).toEqual(5000);
    });

    test('send all to shielded', async () => {
      const outputs = [{ address: U1, amount: '' }];
      const txn = await prepare(createTxn(outputs, { isSendAll: true }));
      expect(txn.computedData.shieldedOutput?.value).toEqual(497000);
      expect(txn.userInputs.outputs[0].amount).toEqual('497000');
      expect(txn.computedData.outputs).toHaveLength(0);
    });

    test('send all checks dust on the final amount', async () => {
      const outputs = [{ address: T1_OTHER, amount: '' }];
      const dust = await prepare(
        createTxn(outputs, { isSendAll: true, utxoValues: [5000] }),
      );
      expect(dust.userInputs.outputs[0].amount).toEqual('3000');
      expect(dust.validation.isNotOverDustThreshold).toEqual([true]);

      const typedBefore = [{ address: T1_OTHER, amount: '100' }];
      const notDust = await prepare(
        createTxn(typedBefore, { isSendAll: true }),
      );
      expect(notDust.validation.isNotOverDustThreshold).toEqual([false]);
    });

    test('empty amount is not a balance error', async () => {
      const txn = await prepare(createTxn([{ address: T1_OTHER, amount: '' }]));
      expect(txn.validation.hasEnoughBalance).toBe(true);
      // no change output while nothing is being sent
      expect(txn.computedData.outputs).toEqual([
        { address: T1_OTHER, value: 0 },
      ]);
    });

    test('uses the largest coins first', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '20000' }], {
          utxoValues: [6000, 30000, 7000],
        }),
      );
      expect(txn.computedData.inputs.map(i => i.value)).toEqual([30000]);
    });

    test('skips the change output when coins cover amount and fee', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '10000' }], {
          utxoValues: [30000, 12000, 9000],
        }),
      );
      expect(txn.computedData.inputs.map(i => i.value)).toEqual([12000]);
      expect(txn.computedData.outputs).toEqual([
        { address: T1_OTHER, value: 10000 },
      ]);
      expect(txn.computedData.fee).toEqual(2000);
    });

    test('keeps largest first when skipping change costs more fee', async () => {
      const txn = await prepare(
        createTxn([{ address: T1_OTHER, amount: '12000' }], {
          utxoValues: [30000, 5000, 5000, 5000],
        }),
      );
      expect(txn.computedData.inputs.map(i => i.value)).toEqual([30000]);
      expect(txn.computedData.fee).toEqual(2000);
    });

    test('flags errors', async () => {
      const tooMuch = await prepare(
        createTxn([{ address: T1_OTHER, amount: '499000' }]),
      );
      expect(tooMuch.validation.hasEnoughBalance).toBe(false);

      const dust = await prepare(
        createTxn([{ address: T1_OTHER, amount: '4000' }]),
      );
      expect(dust.validation.isNotOverDustThreshold).toEqual([true]);

      const memo = await prepare(
        createTxn([{ address: U1, amount: '10000' }], {
          memo: 'x'.repeat(513),
        }),
      );
      expect(memo.validation.isMemoTooLong).toBe(true);

      const twoWithShielded = await prepare(
        createTxn([
          { address: U1, amount: '10000' },
          { address: T1_OTHER, amount: '10000' },
        ]),
      );
      expect(twoWithShielded.validation.outputs).toEqual([false, true]);

      const invalid = await prepare(
        createTxn([
          { address: 'tm9iMLAuYMzJ6jtFLcA7rzUmfreGuKvr7Ma', amount: '10000' },
        ]),
      );
      expect(invalid.validation.outputs).toEqual([false]);

      for (const bad of ['0', '-5000', '1.5']) {
        const result = await prepare(
          createTxn([
            { address: T1_OTHER, amount: '20000' },
            { address: T1_OTHER, amount: bad },
          ]),
        );
        expect(result.validation.zeroAmountNotAllowed).toBe(true);
        expect(result.validation.hasEnoughBalance).toBe(false);
      }
    });
  });

  describe('signTransaction v6', () => {
    const builderResult = {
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
    };

    const sign = async (transaction: IPreparedZcashTransaction) =>
      lastValueFrom(
        support.signTransaction({
          db,
          connection: {} as any,
          transaction,
          account,
        }),
      );

    test('gives the broadcast hex of 129800a3', async () => {
      const txn = await prepare(createTxn([{ address: U1, amount: '10000' }]));
      mockBuildShielded.mockResolvedValue(builderResult);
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

    test('rejects a builder result that pays a different amount', async () => {
      const txn = await prepare(createTxn([{ address: U1, amount: '20000' }]));
      mockBuildShielded.mockResolvedValue(builderResult);

      await expect(sign(txn)).rejects.toMatchObject({
        isZcashError: true,
        code: 'ZCASH_SHIELDED_BUILD_FAILED',
        message: expect.stringContaining('shielded transaction mismatch'),
      });
      expect(mockSignTxn).not.toHaveBeenCalled();
    });
  });
});
