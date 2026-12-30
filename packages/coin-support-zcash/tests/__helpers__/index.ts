import type { IPreparedZcashTransaction } from '../../src';
import v6Unsigned from '../__fixtures__/v6Unsigned.json';

// Test wallet addresses from the mainnet transaction 129800a3
export const T1_0_0 = 't1PYBGVtM6pg6hRYKQiWMwiqnfiCMYHRJaT';
export const T1_1_0 = 't1YWW9HRCEv1hKmxPXz3VP2wp1UPbsMA2XS';
export const T1_OTHER = 't3JZe8uVCra9T1mot8DC99s7GVsDKFy2Xa2';
export const U1 = v6Unsigned.shielded.address;

export const account: any = {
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

export const db: any = { account: { getOne: async () => account } };

export const BLOCK_HEIGHT = v6Unsigned.expiry_height - 40;

export const createTxn = (
  outputs: { address: string; amount: string; memo?: string }[],
  extra: { isSendAll?: boolean; utxoValues?: number[] } = {},
): IPreparedZcashTransaction => ({
  accountId: account.__id,
  validation: {} as any,
  userInputs: {
    outputs,
    isSendAll: Boolean(extra.isSendAll),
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

export const changeAddressMock = async () => ({
  address: T1_1_0,
  derivationPath: "m/44'/133'/0'/1/0",
});
