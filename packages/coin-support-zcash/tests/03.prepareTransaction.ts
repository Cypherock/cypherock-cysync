import { describe, expect, jest, test } from '@jest/globals';

import v6Unsigned from './__fixtures__/v6Unsigned.json';
import {
  createTxn,
  changeAddressMock,
  db,
  T1_1_0,
  T1_OTHER,
  U1,
  account,
} from './__helpers__';

jest.mock('../src/services', () => ({
  ...(jest.requireActual('../src/services') as object),
  getFirstUnusedAddress: () => changeAddressMock(),
}));

// eslint-disable-next-line import/first
import { IPreparedZcashTransaction, ZcashSupport } from '../src';

const support = new ZcashSupport();
const prepare = (txn: IPreparedZcashTransaction) =>
  support.prepareTransaction({ accountId: account.__id, db, txn });

describe('03. Prepare Transaction', () => {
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

  test('memo on a u1 output goes to the shielded output', async () => {
    const txn = await prepare(
      createTxn([{ address: U1, amount: '10000', memo: 'hello' }]),
    );
    expect(txn.computedData.shieldedOutput?.memo).toEqual('hello');
  });

  test('memo on a t1 output is not sent', async () => {
    const txn = await prepare(
      createTxn([
        { address: T1_OTHER, amount: '10000', memo: 'x'.repeat(513) },
      ]),
    );
    expect(txn.computedData.version).toEqual(5);
    expect(txn.computedData.shieldedOutput).toBeUndefined();
    expect(txn.validation.isMemoTooLong).toBe(false);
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
    const notDust = await prepare(createTxn(typedBefore, { isSendAll: true }));
    expect(notDust.validation.isNotOverDustThreshold).toEqual([false]);
  });

  test('empty amount is not a balance error', async () => {
    const txn = await prepare(createTxn([{ address: T1_OTHER, amount: '' }]));
    expect(txn.validation.hasEnoughBalance).toBe(true);
    // no change output while nothing is being sent
    expect(txn.computedData.outputs).toEqual([{ address: T1_OTHER, value: 0 }]);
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
      createTxn([{ address: U1, amount: '10000', memo: 'x'.repeat(513) }]),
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
