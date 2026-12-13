import { describe, expect, test } from '@jest/globals';

import {
  getSigners,
  getSpendableBalance,
  getSpendableUtxos,
  isSingleAddressMode,
} from '../src/operations/accountState';
import {
  CardanoChain,
  classifyAccountTransaction,
  deriveAccountPublicKey,
  deriveBaseAddress,
  discoverAccountAddresses,
  getFirstExternalAddress,
  getNextChangeAddress,
  getNextReceiveAddress,
} from '../src/utils';

/* account 0' of "abandon abandon ... about" (Icarus, no passphrase) */
const ACCOUNT_XPUB = {
  publicKey: 'beb7e770b3d0f1932b0a2f3a63285bf9ef7d3e461d55446d6a3911d8f0ee55c0',
  chainCode: 'b0e2df16538508046649d0e6d5b32969555a23f2f1ebf2db2819359b0d88bd16',
};
const STAKE_KEY = deriveAccountPublicKey(ACCOUNT_XPUB, CardanoChain.stake, 0);

const addressAt = (chain: number, index: number) =>
  deriveBaseAddress(
    deriveAccountPublicKey(ACCOUNT_XPUB, chain, index),
    STAKE_KEY,
    'testnet',
  );

// the account's stake key with a payment key that is not the account's
const FOREIGN_ADDRESS = deriveBaseAddress(
  deriveAccountPublicKey(ACCOUNT_XPUB, CardanoChain.stake, 1),
  STAKE_KEY,
  'testnet',
);

const discover = (usedAddresses: string[], gapLimit = 5) =>
  discoverAccountAddresses({
    accountXpub: ACCOUNT_XPUB,
    stakePublicKey: STAKE_KEY,
    network: 'testnet',
    usedAddresses,
    gapLimit,
  });

const onChain = (addresses: ReturnType<typeof discover>, chain: number) =>
  addresses.filter(a => a.chain === chain).map(a => a.index);

const utxo = (address: string, lovelace: string, hasAssets = false) => ({
  txHash: '00'.repeat(32),
  outputIndex: 0,
  lovelace,
  assets: hasAssets ? [{ unit: 'aa', quantity: '1' }] : [],
  address,
  paymentCred: '',
});

describe('address discovery', () => {
  test('stops after the gap limit on each chain', () => {
    const addresses = discover([]);
    expect(onChain(addresses, CardanoChain.external)).toEqual([0, 1, 2, 3, 4]);
    expect(onChain(addresses, CardanoChain.internal)).toEqual([0, 1, 2, 3, 4]);
    expect(addresses.every(a => !a.isUsed)).toBe(true);
  });

  test('searches past the last used address of each chain', () => {
    const addresses = discover([addressAt(0, 3), addressAt(1, 4)]);
    expect(onChain(addresses, CardanoChain.external)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect(onChain(addresses, CardanoChain.internal)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(addresses.filter(a => a.isUsed).map(a => a.address)).toEqual([
      addressAt(0, 3),
      addressAt(1, 4),
    ]);
  });

  test('does not find an address past the gap', () => {
    const addresses = discover([addressAt(0, 5)]);
    expect(onChain(addresses, CardanoChain.external)).toEqual([0, 1, 2, 3, 4]);
    expect(addresses.some(a => a.isUsed)).toBe(false);
  });

  test('does not count an address with another payment key', () => {
    const addresses = discover([FOREIGN_ADDRESS]);
    expect(addresses.some(a => a.address === FOREIGN_ADDRESS)).toBe(false);
    expect(addresses.every(a => !a.isUsed)).toBe(true);
  });

  test('sends change to the first unused internal address', () => {
    const addresses = discover([addressAt(1, 0), addressAt(0, 1)]);
    expect(getNextChangeAddress(addresses)).toMatchObject({
      chain: 1,
      index: 1,
      address: addressAt(1, 1),
    });
  });

  test('receives on the first unused external address', () => {
    const addresses = discover([addressAt(0, 0), addressAt(0, 2)]);
    expect(getNextReceiveAddress(addresses)).toMatchObject({
      chain: 0,
      index: 1,
      address: addressAt(0, 1),
    });
  });
});

describe('spendable balance', () => {
  const addresses = discover([
    addressAt(0, 0),
    addressAt(0, 1),
    addressAt(1, 0),
  ]);
  const state = {
    addresses,
    utxos: [
      utxo(addressAt(0, 0), '3000000'),
      utxo(addressAt(0, 1), '2000000'),
      utxo(addressAt(0, 1), '4000000'),
      utxo(addressAt(0, 1), '9000000', true),
      utxo(addressAt(1, 0), '50000000'),
      utxo(FOREIGN_ADDRESS, '70000000'),
    ],
  };

  test('spends ADA-only UTxOs of every own address, largest first', () => {
    const spendable = getSpendableUtxos(state);
    expect(
      spendable.map(u => [u.owner.chain, u.owner.index, u.lovelace]),
    ).toEqual([
      [1, 0, '50000000'],
      [0, 1, '4000000'],
      [0, 0, '3000000'],
      [0, 1, '2000000'],
    ]);
    // token UTxOs and foreign addresses are left out
    expect(getSpendableBalance(state).toString()).toEqual('59000000');
  });

  test('signs once per distinct input address', () => {
    const signers = getSigners(getSpendableUtxos(state));
    expect(signers.map(a => [a.chain, a.index])).toEqual([
      [1, 0],
      [0, 1],
      [0, 0],
    ]);
  });
});

describe('transaction classification', () => {
  const own = new Set([addressAt(0, 0), addressAt(0, 1)]);
  const OTHER = 'addr_test1other';

  test('receive counts what reached the account', () => {
    expect(
      classifyAccountTransaction(
        {
          inputs: [{ address: OTHER, lovelace: '10000000' }],
          outputs: [
            { address: addressAt(0, 1), lovelace: '4000000' },
            { address: OTHER, lovelace: '5800000' },
          ],
        },
        own,
      ),
    ).toEqual({ isSend: false, amount: BigInt(4000000) });
  });

  test('send counts what went to other addresses', () => {
    expect(
      classifyAccountTransaction(
        {
          inputs: [{ address: addressAt(0, 0), lovelace: '10000000' }],
          outputs: [
            { address: OTHER, lovelace: '3000000' },
            { address: addressAt(0, 0), lovelace: '6800000' },
          ],
        },
        own,
      ),
    ).toEqual({ isSend: true, amount: BigInt(3000000) });
  });

  test('a transfer between own addresses sends nothing', () => {
    expect(
      classifyAccountTransaction(
        {
          inputs: [{ address: addressAt(0, 0), lovelace: '10000000' }],
          outputs: [{ address: addressAt(0, 1), lovelace: '9800000' }],
        },
        own,
      ),
    ).toEqual({ isSend: true, amount: BigInt(0) });
  });
});

describe('single address mode', () => {
  test('is on unless turned off', () => {
    expect(isSingleAddressMode(undefined)).toBe(true);
    expect(isSingleAddressMode({})).toBe(true);
    expect(isSingleAddressMode({ isSingleAddress: true })).toBe(true);
    expect(isSingleAddressMode({ isSingleAddress: false })).toBe(false);
  });

  test('uses the first external address even once it is used', () => {
    const addresses = discover([addressAt(0, 0), addressAt(1, 0)]);
    expect(getFirstExternalAddress(addresses)).toMatchObject({
      chain: 0,
      index: 0,
      address: addressAt(0, 0),
    });
    // with the mode off, receive and change move on instead
    expect(getNextReceiveAddress(addresses).index).toBe(1);
    expect(getNextChangeAddress(addresses).index).toBe(1);
  });
});
