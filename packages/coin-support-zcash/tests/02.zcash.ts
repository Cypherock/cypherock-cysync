import { readFileSync } from 'fs';
import path from 'path';

import { describe, expect, test } from '@jest/globals';
import { sha256 } from '@noble/hashes/sha2';
import {
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8ToBytes,
} from '@noble/hashes/utils';
import { base58check, bech32m } from '@scure/base';

import v6Signatures from './__fixtures__/v6Signatures.json';
import v6Unsigned from './__fixtures__/v6Unsigned.json';
import vectors from './__fixtures__/zip244Vectors.json';

import { ZcashSupport } from '../src';
import { validateAddress } from '../src/operations/validateAddress';
import {
  blake,
  compressPublicKey,
  createScriptSig,
  decodeUnifiedAddress,
  getAddressType,
  getRecipientKind,
  getSighash,
  getTxid,
  getZip317Fee,
  IZcashTx,
  ORCHARD_TYPECODE,
  parseTransaction,
  publicKeyToAddress,
  serializeTransaction,
  transparentAddressToScript,
} from '../src/utils';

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

  describe('rejects malformed data', () => {
    const b58 = base58check(sha256);
    const xor = (a: Uint8Array, b: Uint8Array) =>
      // eslint-disable-next-line no-bitwise
      a.map((v, i) => v ^ b[i]);
    const tag = (name: string, i: number) =>
      concatBytes(utf8ToBytes(name), new Uint8Array([i, 0, 0]));
    // Forward ZIP 316 F4Jumble; shortcut: one G block, so messages up to 128 bytes only
    const f4jumble = (message: Uint8Array) => {
      const left = Math.min(64, Math.floor(message.length / 2));
      const right = message.length - left;
      const H = (i: number, u: Uint8Array) =>
        blake(tag('UA_F4Jumble_H', i), u, left);
      const G = (i: number, u: Uint8Array) =>
        blake(tag('UA_F4Jumble_G', i), u, 64).slice(0, right);
      const x = xor(message.slice(left), G(0, message.slice(0, left)));
      const y = xor(message.slice(0, left), H(0, x));
      const d = xor(x, G(1, y));
      return concatBytes(xor(y, H(1, d)), d);
    };
    const encodeUnified = (raw: Uint8Array, prefix = 'u') =>
      bech32m.encode(prefix, bech32m.toWords(f4jumble(raw)), false);
    const PADDING = concatBytes(utf8ToBytes('u'), new Uint8Array(15));
    const receiver = (typecode: number, length: number) =>
      concatBytes(new Uint8Array([typecode, length]), new Uint8Array(length));

    test('transparent address with a wrong length or prefix', () => {
      expect(() =>
        transparentAddressToScript(b58.encode(new Uint8Array(21))),
      ).toThrow('Invalid transparent address');
      // testnet t-address prefix 1d25
      expect(() =>
        transparentAddressToScript(
          b58.encode(concatBytes(hexToBytes('1d25'), new Uint8Array(20))),
        ),
      ).toThrow('Not a Zcash mainnet transparent address');
    });

    test('public key that is not 33 or 65 bytes', () => {
      expect(() => compressPublicKey(new Uint8Array(64))).toThrow(
        'Invalid public key',
      );
      // 65 bytes without the 04 prefix
      expect(() => compressPublicKey(new Uint8Array(65))).toThrow(
        'Invalid public key',
      );
    });

    test('unified address', () => {
      const orchard = receiver(ORCHARD_TYPECODE, 43);
      // the test encoder is right: an ordered address decodes
      expect(
        decodeUnifiedAddress(encodeUnified(concatBytes(orchard, PADDING))).get(
          ORCHARD_TYPECODE,
        ),
      ).toHaveLength(43);

      expect(() =>
        decodeUnifiedAddress(
          encodeUnified(concatBytes(orchard, PADDING), 'utest'),
        ),
      ).toThrow('Not a mainnet unified address');
      expect(() =>
        decodeUnifiedAddress(encodeUnified(new Uint8Array(17))),
      ).toThrow('Unified address too short');
      expect(() =>
        decodeUnifiedAddress(
          encodeUnified(concatBytes(orchard, new Uint8Array(16))),
        ),
      ).toThrow('Invalid unified address padding');
      // Orchard (3) before Sapling (2)
      expect(() =>
        decodeUnifiedAddress(
          encodeUnified(concatBytes(orchard, receiver(2, 43), PADDING)),
        ),
      ).toThrow('Unified address receivers out of order');
    });

    test('transaction that is not a transparent v5/v6', () => {
      const empty: IZcashTx = {
        version: 5,
        branchId: 0x77190ad9,
        lockTime: 0,
        expiryHeight: 0,
        inputs: [],
        outputs: [],
      };
      const raw = serializeTransaction(empty);
      expect(parseTransaction(raw).version).toEqual(5);

      expect(() => parseTransaction(new Uint8Array(raw.length))).toThrow(
        'Not a v5/v6 Zcash transaction',
      );
      // first byte after the outputs: Sapling spend count
      const sapling = raw.slice();
      sapling[22] = 1;
      expect(() => parseTransaction(sapling)).toThrow(
        'Transaction has Sapling/Orchard parts',
      );
      expect(() =>
        parseTransaction(concatBytes(raw, new Uint8Array([0]))),
      ).toThrow('Trailing bytes after transaction');
    });

    test('signature too long for a scriptSig push', () => {
      expect(() =>
        createScriptSig(
          new Uint8Array(0x4c),
          hexToBytes(v6Signatures[0].pubkey),
        ),
      ).toThrow('Push too long');
    });

    test('unknown coin id and signMessage', () => {
      expect(() => validateAddress({ address: T1_0_0, coinId: 'btc' })).toThrow(
        'Cannot find coin details for coin: btc',
      );
      expect(() => new ZcashSupport().signMessage()).toThrow(
        'Method not implemented',
      );
    });
  });
});
