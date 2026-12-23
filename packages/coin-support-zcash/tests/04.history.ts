import { readFileSync } from 'fs';
import path from 'path';

import { describe, expect, test } from '@jest/globals';

import { keepSentShieldedAddresses } from '../src/operations/syncAccount';
import { mapBlockbookTxnToDb, SHIELDED_ADDRESS } from '../src/utils';

const T1_0_0 = 't1PYBGVtM6pg6hRYKQiWMwiqnfiCMYHRJaT';
const T1_1_0 = 't1YWW9HRCEv1hKmxPXz3VP2wp1UPbsMA2XS';
const T1_OTHER = 't1gyHV1yo8LF5ePovv6g2bdEyNDaoV2QpBR';

const account: any = {
  __id: 'account-1',
  walletId: 'wallet-1',
  assetId: 'zcash',
  familyId: 'zcash',
};
const mine = [T1_0_0, T1_1_0].map(a => a.toLowerCase());

const blockbookTxn = (overrides: any) => ({
  txid: 'aa',
  version: 6,
  vin: [],
  vout: [],
  blockHash: '',
  blockHeight: 100,
  confirmations: 5,
  blockTime: 1700000000,
  value: '0',
  valueIn: '0',
  fees: '0',
  hex: '',
  ...overrides,
});

describe('04. History', () => {
  test('v6 send to shielded (129800a3): amount and real fee', () => {
    const hex = readFileSync(
      path.join(__dirname, '__fixtures__/v6Signed.hex'),
      'utf8',
    ).trim();
    // Blockbook does not read the bundle: its fee includes the shielded amount
    const [txn] = mapBlockbookTxnToDb(
      account,
      [
        blockbookTxn({
          hex,
          vin: [{ addresses: [T1_0_0], value: '500000' }],
          vout: [{ addresses: [T1_1_0], value: '487000' }],
          fees: '13000',
        }),
      ],
      mine,
    );

    expect(txn.type).toEqual('send');
    expect(txn.amount).toEqual('10000');
    expect(txn.fees).toEqual('3000');
    expect(txn.outputs).toContainEqual({
      address: SHIELDED_ADDRESS,
      amount: '10000',
      isMine: false,
    });
  });

  test('receive funded from the shielded pool shows a shielded sender', () => {
    const [txn] = mapBlockbookTxnToDb(
      account,
      [
        blockbookTxn({
          version: 5,
          vout: [{ addresses: [T1_0_0], value: '7000' }],
          fees: '10000',
        }),
      ],
      mine,
    );

    expect(txn.type).toEqual('receive');
    expect(txn.amount).toEqual('7000');
    expect(txn.inputs).toEqual([
      { address: SHIELDED_ADDRESS, amount: '17000', isMine: false },
    ]);
  });

  test('transparent send', () => {
    const [txn] = mapBlockbookTxnToDb(
      account,
      [
        blockbookTxn({
          version: 5,
          vin: [{ addresses: [T1_0_0], value: '500000' }],
          vout: [
            { addresses: [T1_OTHER], value: '10000' },
            { addresses: [T1_1_0], value: '488000' },
          ],
          fees: '2000',
        }),
      ],
      mine,
    );

    expect(txn.type).toEqual('send');
    expect(txn.amount).toEqual('10000');
    expect(txn.fees).toEqual('2000');
  });

  test('keeps the u1 address this app saved when it sent the tx', async () => {
    const U1 = 'u1example';
    const synced: any[] = [
      {
        hash: 'h1',
        accountId: 'a',
        outputs: [{ address: SHIELDED_ADDRESS, amount: '10000' }],
      },
      {
        hash: 'h2',
        accountId: 'a',
        outputs: [{ address: SHIELDED_ADDRESS, amount: '5000' }],
      },
    ];
    const db: any = {
      transaction: {
        getOne: async ({ hash }: { hash: string }) =>
          hash === 'h1'
            ? { outputs: [{ address: U1, amount: '10000' }] }
            : undefined,
      },
    };
    await keepSentShieldedAddresses(db, synced);
    expect(synced[0].outputs[0].address).toEqual(U1);
    expect(synced[1].outputs[0].address).toEqual(SHIELDED_ADDRESS);
  });

  test('account without an id', () => {
    expect(() => mapBlockbookTxnToDb({ ...account, __id: undefined })).toThrow(
      'Account id is not defined',
    );
  });
});
