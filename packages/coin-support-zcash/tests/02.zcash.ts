import { readFileSync } from 'fs';
import path from 'path';

import { describe, expect, test } from '@jest/globals';

import { bytesToHex, hexToBytes } from '@noble/hashes/utils';

import {
  createScriptSig,
  getAddressType,
  getRecipientKind,
  getSighash,
  getTxid,
  getZip317Fee,
  parseTransaction,
  publicKeyToAddress,
  serializeTransaction,
  transparentAddressToScript,
} from '../src/utils';

import vectors from './__fixtures__/zip244Vectors.json';
import v6Signatures from './__fixtures__/v6Signatures.json';
import v6Unsigned from './__fixtures__/v6Unsigned.json';

const v6Signed = readFileSync(
  path.join(__dirname, '__fixtures__/v6Signed.hex'),
  'utf8',
).trim();

const T1_0_0 = 't1PYBGVtM6pg6hRYKQiWMwiqnfiCMYHRJaT';
const T1_1_0 = 't1YWW9HRCEv1hKmxPXz3VP2wp1UPbsMA2XS';
const T3 = 't3JZe8uVCra9T1mot8DC99s7GVsDKFy2Xa2';
const U1 = v6Unsigned.shielded.address;

describe('02. Zcash primitives', () => {
  describe('addresses', () => {
    test('t1 from public key matches the spent script', () => {
      const pubkey = hexToBytes(v6Signatures[0].pubkey);
      expect(publicKeyToAddress(pubkey)).toEqual(T1_0_0);
      expect(bytesToHex(transparentAddressToScript(T1_0_0))).toEqual(
        v6Unsigned.inputs[0].script_pubkey,
      );
      expect(bytesToHex(transparentAddressToScript(T1_1_0))).toEqual(
        v6Unsigned.outputs[0].script_pubkey,
      );
    });

    test('accepts t1, t3 and u1 with an Orchard receiver', () => {
      expect(getAddressType(T1_0_0)).toEqual('p2pkh');
      expect(getAddressType(T3)).toEqual('p2sh');
      expect(getAddressType(U1)).toEqual('unified');
    });

    test('rejects testnet, Sapling and broken addresses', () => {
      expect(getAddressType('tm9iMLAuYMzJ6jtFLcA7rzUmfreGuKvr7Ma')).toBe(
        undefined,
      );
      expect(
        getAddressType(
          'zs1z7rejlpsa98s2rrrfkwmaxu53e4ue0ulcrw0h4x5g8jl04tak0d3mm47vdtahatqrlkngh9sly',
        ),
      ).toBe(undefined);
      expect(getAddressType(`${U1.slice(0, -1)}q`)).toBe(undefined);
      expect(getAddressType(`${T1_0_0.slice(0, -1)}b`)).toBe(undefined);
      expect(getAddressType('')).toBe(undefined);
    });

    test('classifies recipients for the send screen', () => {
      expect(getRecipientKind(T1_0_0)).toBe('transparent');
      expect(getRecipientKind(T3)).toBe('transparent');
      expect(getRecipientKind(U1)).toBe('shielded');
      expect(getRecipientKind('tm9iMLAuYMzJ6jtFLcA7rzUmfreGuKvr7Ma')).toBe(
        'unsupportedType',
      );
      expect(
        getRecipientKind(
          'zs1z7rejlpsa98s2rrrfkwmaxu53e4ue0ulcrw0h4x5g8jl04tak0d3mm47vdtahatqrlkngh9sly',
        ),
      ).toBe('unsupportedType');
      // ZIP 320 TEX address
      expect(
        getRecipientKind('tex1s2rt77ggv6q989lr49rkgzmh5slsksa9khdgte'),
      ).toBe('unsupportedType');
      expect(getRecipientKind(`${U1.slice(0, -1)}q`)).toBe('invalid');
      expect(getRecipientKind('hello')).toBe('invalid');
    });
  });

  describe('ZIP 244 official vectors', () => {
    test.each(vectors.map((v, i) => [i, v]))('vector %i', (_, v: any) => {
      const tx = parseTransaction(
        hexToBytes(v.tx),
        v.amounts,
        v.scriptPubKeys.map(hexToBytes),
      );
      expect(bytesToHex(serializeTransaction(tx))).toEqual(v.tx);
      expect(getTxid(tx)).toEqual(v.txid);
      if (v.sighashAll) {
        expect(getSighash(tx, v.transparentInput)).toEqual(v.sighashAll);
      }
    });
  });

  describe('mainnet v6 transaction 129800a3', () => {
    const { inputs } = v6Unsigned;
    const parse = (hex: string) =>
      parseTransaction(
        hexToBytes(hex),
        inputs.map(i => i.value),
        inputs.map(i => hexToBytes(i.script_pubkey)),
      );

    test('txid, sighash and value balance', () => {
      const tx = parse(v6Unsigned.unsigned_tx);
      expect(tx.version).toEqual(6);
      expect(getTxid(tx)).toEqual(v6Unsigned.txid);
      expect(getSighash(tx, 0)).toEqual(inputs[0].sighash);
      expect(tx.ironwood?.valueBalance).toEqual(-v6Unsigned.shielded.value);
      expect(bytesToHex(tx.ironwoodRaw as Uint8Array)).toEqual(
        v6Unsigned.ironwood_bundle,
      );
    });

    test('adding scriptSigs gives the broadcast hex, same txid', () => {
      const tx = parse(v6Unsigned.unsigned_tx);
      tx.inputs[0].scriptSig = createScriptSig(
        hexToBytes(v6Signatures[0].signature),
        hexToBytes(v6Signatures[0].pubkey),
      );
      expect(bytesToHex(serializeTransaction(tx))).toEqual(v6Signed);
      expect(getTxid(tx)).toEqual(v6Unsigned.txid);
    });
  });

  describe('ZIP 317 fee', () => {
    const fee = (inputCount: number, outputCount: number, actions = 0) =>
      getZip317Fee({
        marginalFee: 1000,
        graceActions: 2,
        inputCount,
        outputCount,
        ironwoodActions: actions,
      });

    test('transparent', () => {
      expect(fee(1, 1)).toEqual(2000);
      expect(fee(1, 2)).toEqual(2000);
      expect(fee(3, 2)).toEqual(3000);
    });

    test('to shielded', () => {
      expect(fee(1, 1, 2)).toEqual(v6Unsigned.fee);
      expect(fee(1, 0, 2)).toEqual(3000);
      expect(fee(2, 1, 2)).toEqual(4000);
    });
  });
});
