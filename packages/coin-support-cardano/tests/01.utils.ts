import { describe, expect, test } from '@jest/globals';
import { ed25519 } from '@noble/curves/ed25519';

import {
  deriveBaseAddress,
  deriveStakeAddress,
  encodeSignedTransaction,
  encodeTransactionBody,
  estimateFee,
  getMinUtxoLovelace,
  getTransactionHash,
  isValidOutputAddress,
  verifySignature,
} from '../src/utils';

const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');

/* keys and addresses returned by an X1 for m/1852'/1815'/0'/0/0 */
const PAYMENT_KEY =
  'c684d2778b68cca54eac77736378bc79e950762a1f7bcf5d5edafc3ced57707b';
const STAKE_KEY =
  'cd44bc8c3454b85947df897b5c91c042b87819f46ada17f3365ea051d795de72';
const BASE_ADDRESS =
  'addr_test1qpx9mjly7mr5wp9vms4rtmh7562aqn36ep07zdhfd0vlqu4h8f9vhw7qtr7w3l5c4fvn6ny2nr05z3w8yvutf66n3e3qlf6d8u';
const ENTERPRISE_ADDRESS =
  'addr_test1vpx9mjly7mr5wp9vms4rtmh7562aqn36ep07zdhfd0vlqusynl584';
const STAKE_ADDRESS =
  'stake_test1uzmn5jkth0q93l8gl6v25kfafj9f3h6pghrjxw95adfcucsnud8p5';

const FEE_PARAMS = {
  minFeeA: '44',
  minFeeB: '155381',
  coinsPerUtxoByte: '4310',
};

/* body built by cardano-serialization-lib, signed by an X1 and accepted on-chain */
const REFERENCE = {
  input: {
    txHash: '70472345f562e3045dfa305dbdc9000767d51cab6dd1945497d80e09dc34be2a',
    outputIndex: 0,
    lovelace: '0',
  },
  outputs: [
    { address: ENTERPRISE_ADDRESS, lovelace: '5000000' },
    { address: ENTERPRISE_ADDRESS, lovelace: '994833971' },
  ],
  fee: '166029',
  ttl: 0x3b6a,
  body: 'a400d901028182582070472345f562e3045dfa305dbdc9000767d51cab6dd1945497d80e09dc34be2a00018282581d604c5dcbe4f6c74704acdc2a35eefea695d04e3ac85fe136e96bd9f0721a004c4b4082581d604c5dcbe4f6c74704acdc2a35eefea695d04e3ac85fe136e96bd9f0721a3b4bf633021a0002888d03193b6a',
  hash: 'aa0ebefa3030d92286c167cff0084b888b99911f49524aaa120f1d269ecd48ed',
};

describe('01. Cardano utils', () => {
  describe('addresses', () => {
    test('derives the same base address as the device', () => {
      expect(deriveBaseAddress(PAYMENT_KEY, STAKE_KEY, 'testnet')).toEqual(
        BASE_ADDRESS,
      );
    });

    test('derives the same stake address as the device', () => {
      expect(deriveStakeAddress(STAKE_KEY, 'testnet')).toEqual(STAKE_ADDRESS);
    });

    test('accepts base and enterprise outputs on the right network', () => {
      expect(isValidOutputAddress(BASE_ADDRESS, 'testnet')).toEqual(true);
      expect(isValidOutputAddress(ENTERPRISE_ADDRESS, 'testnet')).toEqual(true);
    });

    test('rejects addresses the firmware would refuse', () => {
      // wrong network
      expect(isValidOutputAddress(BASE_ADDRESS, 'mainnet')).toEqual(false);
      // reward address as an output
      expect(isValidOutputAddress(STAKE_ADDRESS, 'testnet')).toEqual(false);
      // garbage / bad checksum
      expect(isValidOutputAddress('addr_test1xyz', 'testnet')).toEqual(false);
      expect(
        isValidOutputAddress(`${BASE_ADDRESS.slice(0, -1)}q`, 'testnet'),
      ).toEqual(false);
    });
  });

  describe('transaction', () => {
    const body = encodeTransactionBody({
      inputs: [REFERENCE.input],
      outputs: REFERENCE.outputs,
      fee: REFERENCE.fee,
      ttl: REFERENCE.ttl,
    });

    test('encodes the body byte-for-byte like cardano-serialization-lib', () => {
      expect(hex(body)).toEqual(REFERENCE.body);
    });

    test('computes the transaction id', () => {
      expect(hex(getTransactionHash(body))).toEqual(REFERENCE.hash);
    });

    test('estimates exactly the ledger min fee for the signed size', () => {
      const fee = estimateFee(
        FEE_PARAMS,
        [REFERENCE.input],
        REFERENCE.outputs,
        REFERENCE.ttl,
      );
      // signed tx = 1 + body (128) + witness set (104) + 2 = 235 bytes
      expect(fee.toString()).toEqual((44 * 235 + 155381).toString());
    });

    test('adds the size of every extra signature to the fee', () => {
      const fee = (signers: number) =>
        estimateFee(
          FEE_PARAMS,
          [REFERENCE.input],
          REFERENCE.outputs,
          REFERENCE.ttl,
          signers,
        );
      // 101 bytes per vkey witness
      expect((fee(3) - fee(1)).toString()).toEqual((44 * 2 * 101).toString());
      // the witness array header grows by a byte at 24 entries
      expect((fee(24) - fee(23)).toString()).toEqual((44 * 102).toString());
    });

    test('computes min UTxO per address type', () => {
      expect(getMinUtxoLovelace(FEE_PARAMS, BASE_ADDRESS).toString()).toEqual(
        '986990',
      );
      expect(
        getMinUtxoLovelace(FEE_PARAMS, ENTERPRISE_ADDRESS).toString(),
      ).toEqual('866310');
    });

    test('signs, verifies and assembles a transaction', () => {
      const privateKey = ed25519.utils.randomPrivateKey();
      const publicKeyHex = hex(ed25519.getPublicKey(privateKey));
      const signatureHex = hex(
        ed25519.sign(getTransactionHash(body), privateKey),
      );

      expect(verifySignature({ body, publicKeyHex, signatureHex })).toEqual(
        true,
      );
      expect(
        verifySignature({
          body: encodeTransactionBody({
            inputs: [REFERENCE.input],
            outputs: REFERENCE.outputs,
            fee: '1',
            ttl: REFERENCE.ttl,
          }),
          publicKeyHex,
          signatureHex,
        }),
      ).toEqual(false);

      const signed = encodeSignedTransaction({
        body,
        witnesses: [{ publicKeyHex, signatureHex }],
      });
      // [body, {0: [[vkey, sig]]}, true, null]
      expect(signed.startsWith(`84${REFERENCE.body}a10081825820`)).toEqual(
        true,
      );
      expect(signed.endsWith('f5f6')).toEqual(true);
      expect(signed.length / 2).toEqual(1 + body.length + 104 + 2);

      const twoSigners = encodeSignedTransaction({
        body,
        witnesses: [
          { publicKeyHex, signatureHex },
          { publicKeyHex, signatureHex },
        ],
      });
      // {0: [[vkey, sig], [vkey, sig]]}
      expect(twoSigners.startsWith(`84${REFERENCE.body}a10082825820`)).toEqual(
        true,
      );
      expect(twoSigners.length / 2).toEqual(1 + body.length + 205 + 2);
    });
  });
});
