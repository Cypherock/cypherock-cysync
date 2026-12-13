import { describe, expect, test } from '@jest/globals';

import {
  CardanoChain,
  deriveAccountPublicKey,
  deriveBaseAddress,
  deriveChildXpub,
  deriveStakeAddress,
} from '../src/utils';

/*
 * Account 0' of "abandon abandon ... about" (Icarus, no passphrase), with
 * child keys computed by cardano-serialization-lib.
 */
const ACCOUNT_XPUB = {
  publicKey: 'beb7e770b3d0f1932b0a2f3a63285bf9ef7d3e461d55446d6a3911d8f0ee55c0',
  chainCode: 'b0e2df16538508046649d0e6d5b32969555a23f2f1ebf2db2819359b0d88bd16',
};

const CHILDREN: [number, number, string, string][] = [
  [
    0,
    0,
    '7ea09a34aebb13c9841c71397b1cabfec5ddf950405293dee496cac2f437480a',
    '88848e8af62a27a57e982215741c9eac17e6e45cbfd6ea65a0e0dcc03bb777b2',
  ],
  [
    0,
    1,
    '86e24e36b7f0d1ad2afa266179207eb04f02642898bb58a2b6f80e491b658060',
    '5e2d5be510b65aaaaeaa7a764b58538f22ae1c278f06db39d8c39495d4c5ec00',
  ],
  [
    0,
    19,
    'ad732ef78b2cee38ee7d12ab1bbe84b93d1638eb0e1590464bbfada197e0b47a',
    '9c12943ff98533eb42f07d84656c7e369b603188cf0050964fa4528de9749dcf',
  ],
  [
    1,
    0,
    '03bc23b895900a001548d2f6ce9da1dd9a43ae15f4af9ee85a5e937b291b39c0',
    '532bd37a438b5143855cb7f945721772fd9b13274afd06507e5eb1251ab1a10b',
  ],
  [
    1,
    7,
    'baa3656376527bcdd3292428a84e50cb9a18c638f234ca0e16ba265cc3c95282',
    '4119d15733208ccfda995a5906f4a7b80950aeccf00e6c4fdb90b56fbeaa0073',
  ],
  [
    2,
    0,
    '012f5dc3115b8a07981e6e50f5a671e2c6fbb26c3ffde1cd1dcaf40a7fe8f160',
    '30b05b69780015fcee3b00fe0629c58c491db17481241fab0beb92569e34bf16',
  ],
  [
    0,
    2147483647,
    'abd7d9bb84db3a635cc6168fb718a2503e11a5743c59f9f2bee575da50ad7cb4',
    '72020ca235e09b421bdfe6d271c6684abb8ab866486d1a7b15da9fd296e37497',
  ],
];

const BASE_ADDRESS_0_0 =
  'addr_test1qq8ac7qqy0vtulyl7wntmsxc6wex80gvcyjy33qffrhm7sh927ysx5sftuw0dlft05dz3c7revpf7jx0xnlcjz3g69mqkt5dmn';
const STAKE_ADDRESS =
  'stake_test1urj40zgr2gy4788kl54h6x3gu0pukq5lfr8nflufpg5dzas324ywz';

describe('bip32', () => {
  test.each(CHILDREN)('derives %i/%i', (chain, index, publicKey, chainCode) => {
    expect(
      deriveChildXpub(deriveChildXpub(ACCOUNT_XPUB, chain), index),
    ).toEqual({ publicKey, chainCode });
    expect(deriveAccountPublicKey(ACCOUNT_XPUB, chain, index)).toEqual(
      publicKey,
    );
  });

  test('derives the base and stake addresses', () => {
    const payment = deriveAccountPublicKey(
      ACCOUNT_XPUB,
      CardanoChain.external,
      0,
    );
    const stake = deriveAccountPublicKey(ACCOUNT_XPUB, CardanoChain.stake, 0);

    expect(deriveBaseAddress(payment, stake, 'testnet')).toEqual(
      BASE_ADDRESS_0_0,
    );
    expect(deriveStakeAddress(stake, 'testnet')).toEqual(STAKE_ADDRESS);
  });

  test.each([-1, 0x80000000, 1.5])('rejects index %p', index => {
    expect(() => deriveChildXpub(ACCOUNT_XPUB, index)).toThrow();
  });
});
