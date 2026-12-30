// Zcash v5/v6 transactions with transparent parts (plus an outputs-only
// Ironwood bundle in v6) and their ZIP 244 digests.
// Ported from testing_ground/zcash-tools/zcash_tx.py, which mirrors
// zcash_primitives 0.31 and orchard 0.16.
//
// Specs:
// - v5 format: ZIP 225 https://zips.z.cash/zip-0225 and protocol spec
//   § 7.1 https://zips.z.cash/protocol/protocol.pdf#txnencoding
// - v6 format: ZIP 229 https://zips.z.cash/zip-0229
// - txid and sighash: ZIP 244 https://zips.z.cash/zip-0244
// - Ironwood bundle encoding and digest: no separate ZIP cited by the crate;
//   follows zcash_primitives 0.31.0 src/transaction/txid.rs and
//   src/transaction/components/orchard.rs, and orchard 0.16.0
//   src/bundle/commitments.rs
import {
  ByteReader,
  compactSize,
  i64le,
  u32le,
  withLength,
} from '@cypherock/cysync-utils';
import {
  bytesToHex,
  concatBytes,
  hexToBytes,
  utf8ToBytes,
} from '@noble/hashes/utils';

import { blake } from './hash';

const HEADERS: Record<5 | 6, [number, number]> = {
  5: [0x80000005, 0x26a7270a],
  6: [0x80000006, 0xd884b698],
};
const ACTION_SIZE = 820;
export const SIGHASH_ALL = 0x01;
export const DEFAULT_SEQUENCE = 0xffffffff;

export interface IZcashTxInput {
  txid: string; // display (big-endian) hex
  vout: number;
  value: number; // of the coin being spent, not serialized
  scriptPubKey: Uint8Array; // of the coin being spent, not serialized
  sequence: number;
  scriptSig: Uint8Array;
}

export interface IZcashTxOutput {
  value: number;
  scriptPubKey: Uint8Array;
}

export interface IIronwoodBundle {
  actions: Uint8Array[];
  flags: number;
  valueBalance: number;
}

export interface IZcashTx {
  version: 5 | 6;
  branchId: number;
  lockTime: number;
  expiryHeight: number;
  inputs: IZcashTxInput[];
  outputs: IZcashTxOutput[];
  // v6 only: serialized bundle kept opaque, and its parsed fields
  ironwoodRaw?: Uint8Array;
  ironwood?: IIronwoodBundle;
}

const prevout = (input: IZcashTxInput) =>
  concatBytes(hexToBytes(input.txid).reverse(), u32le(input.vout));

const serializeOutput = (output: IZcashTxOutput) =>
  concatBytes(i64le(output.value), withLength(output.scriptPubKey));

const header = (tx: IZcashTx) =>
  concatBytes(
    ...HEADERS[tx.version].map(u32le),
    u32le(tx.branchId),
    u32le(tx.lockTime),
    u32le(tx.expiryHeight),
  );

/** v5 layout per ZIP 225, v6 per ZIP 229. */
export const serializeTransaction = (tx: IZcashTx) => {
  const parts = [header(tx), compactSize(tx.inputs.length)];
  for (const input of tx.inputs) {
    parts.push(
      prevout(input),
      withLength(input.scriptSig),
      u32le(input.sequence),
    );
  }
  parts.push(
    compactSize(tx.outputs.length),
    ...tx.outputs.map(serializeOutput),
  );
  // nSpendsSapling, nOutputsSapling, nActionsOrchard: all empty
  parts.push(new Uint8Array([0, 0, 0]));
  if (tx.version === 6) parts.push(tx.ironwoodRaw ?? new Uint8Array([0]));
  return concatBytes(...parts);
};

// ZIP 244 T.4 (Orchard digest) shape with Ironwood personalizations,
// as in zcash_primitives 0.31.0 txid.rs
const ironwoodDigest = (bundle?: IIronwoodBundle) => {
  if (!bundle) return blake('ZTxIdIronwd_H_v6');
  const c: Uint8Array[] = [];
  const m: Uint8Array[] = [];
  const n: Uint8Array[] = [];
  for (const a of bundle.actions) {
    const enc = a.slice(160, 740);
    // nf, cmx, epk, enc[..52]
    c.push(
      a.slice(32, 64),
      a.slice(96, 128),
      a.slice(128, 160),
      enc.slice(0, 52),
    );
    m.push(enc.slice(52, 564));
    // cv, rk, enc[564..], out_ciphertext
    n.push(a.slice(0, 32), a.slice(64, 96), enc.slice(564), a.slice(740, 820));
  }
  return blake(
    'ZTxIdIronwd_H_v6',
    concatBytes(
      blake('ZTxIdIrnActCH_v6', concatBytes(...c)),
      blake('ZTxIdIrnActMH_v6', concatBytes(...m)),
      blake('ZTxIdIrnActNH_v6', concatBytes(...n)),
      new Uint8Array([bundle.flags]),
      i64le(bundle.valueBalance),
    ),
  );
};

const prevoutsDigest = (tx: IZcashTx) =>
  blake('ZTxIdPrevoutHash', concatBytes(...tx.inputs.map(prevout)));

const sequenceDigest = (tx: IZcashTx) =>
  blake(
    'ZTxIdSequencHash',
    concatBytes(...tx.inputs.map(i => u32le(i.sequence))),
  );

const outputsDigest = (tx: IZcashTx) =>
  blake('ZTxIdOutputsHash', concatBytes(...tx.outputs.map(serializeOutput)));

// ZIP 244 txid digest; v6 adds the Ironwood digest (ZIP 229)
const rootDigest = (tx: IZcashTx, transparentDigest: Uint8Array) => {
  const personalization = concatBytes(
    utf8ToBytes('ZcashTxHash_'),
    u32le(tx.branchId),
  );
  const common = concatBytes(
    blake('ZTxIdHeadersHash', header(tx)),
    transparentDigest,
    blake('ZTxIdSaplingHash'),
  );
  if (tx.version === 5) {
    return blake(
      personalization,
      concatBytes(common, blake('ZTxIdOrchardHash')),
    );
  }
  return blake(
    personalization,
    concatBytes(common, blake('ZTxIdOrchardH_v6'), ironwoodDigest(tx.ironwood)),
  );
};

/** ZIP 244 txid, display hex. scriptSigs do not change it. https://zips.z.cash/zip-0244#txid-digest */
export const getTxid = (tx: IZcashTx) => {
  const transparent =
    tx.inputs.length === 0 && tx.outputs.length === 0
      ? blake('ZTxIdTranspaHash')
      : blake(
          'ZTxIdTranspaHash',
          concatBytes(
            prevoutsDigest(tx),
            sequenceDigest(tx),
            outputsDigest(tx),
          ),
        );
  return bytesToHex(rootDigest(tx, transparent).reverse());
};

/** ZIP 244 SIGHASH_ALL digest for transparent input `index`, hex. https://zips.z.cash/zip-0244#signature-digest */
export const getSighash = (tx: IZcashTx, index: number) => {
  const amounts = blake(
    'ZTxTrAmountsHash',
    concatBytes(...tx.inputs.map(i => i64le(i.value))),
  );
  const scripts = blake(
    'ZTxTrScriptsHash',
    concatBytes(...tx.inputs.map(i => withLength(i.scriptPubKey))),
  );
  const input = tx.inputs[index];
  const inputDigest = blake(
    'Zcash___TxInHash',
    concatBytes(
      prevout(input),
      i64le(input.value),
      withLength(input.scriptPubKey),
      u32le(input.sequence),
    ),
  );
  const transparent = blake(
    'ZTxIdTranspaHash',
    concatBytes(
      new Uint8Array([SIGHASH_ALL]),
      prevoutsDigest(tx),
      amounts,
      scripts,
      sequenceDigest(tx),
      outputsDigest(tx),
      inputDigest,
    ),
  );
  return bytesToHex(rootDigest(tx, transparent));
};

const parseIronwood = (reader: ByteReader): IIronwoodBundle | undefined => {
  const count = reader.compactSize();
  if (count === 0) return undefined;
  const actions: Uint8Array[] = [];
  for (let i = 0; i < count; i += 1) actions.push(reader.bytes(ACTION_SIZE));
  const flags = reader.u8();
  const valueBalance = reader.i64();
  reader.bytes(32); // anchor
  reader.bytes(reader.compactSize()); // proof
  reader.bytes(64 * count + 64); // spendAuthSigs, bindingSig
  return { actions, flags, valueBalance };
};

/**
 * Parse a transparent v5 tx, or a v6 tx whose only shielded part is an
 * Ironwood bundle. Spent amounts and scripts are not in the tx: pass them to
 * compute sighashes.
 */
export const parseTransaction = (
  raw: Uint8Array,
  amounts: number[] = [],
  scriptPubKeys: Uint8Array[] = [],
): IZcashTx => {
  const reader = new ByteReader(raw);
  const headerValue = reader.u32();
  const groupId = reader.u32();
  const version = ([5, 6] as const).find(
    v => HEADERS[v][0] === headerValue && HEADERS[v][1] === groupId,
  );
  if (!version) throw new Error('Not a v5/v6 Zcash transaction');

  const tx: IZcashTx = {
    version,
    branchId: reader.u32(),
    lockTime: reader.u32(),
    expiryHeight: reader.u32(),
    inputs: [],
    outputs: [],
  };

  const inputCount = reader.compactSize();
  for (let i = 0; i < inputCount; i += 1) {
    const txid = bytesToHex(reader.bytes(32).reverse());
    const vout = reader.u32();
    const scriptSig = reader.bytes(reader.compactSize());
    tx.inputs.push({
      txid,
      vout,
      scriptSig,
      sequence: reader.u32(),
      value: amounts[i] ?? 0,
      scriptPubKey: scriptPubKeys[i] ?? new Uint8Array(0),
    });
  }

  const outputCount = reader.compactSize();
  for (let i = 0; i < outputCount; i += 1) {
    const value = reader.i64();
    tx.outputs.push({
      value,
      scriptPubKey: reader.bytes(reader.compactSize()),
    });
  }

  const shielded = reader.bytes(3);
  if (shielded.some(b => b !== 0)) {
    throw new Error('Transaction has Sapling/Orchard parts');
  }

  if (version === 6) {
    const start = reader.pos;
    tx.ironwood = parseIronwood(reader);
    tx.ironwoodRaw = raw.slice(start, reader.pos);
  }
  if (reader.remaining !== 0)
    throw new Error('Trailing bytes after transaction');
  return tx;
};

const push = (data: Uint8Array) => {
  if (data.length >= 0x4c) throw new Error('Push too long');
  return concatBytes(new Uint8Array([data.length]), data);
};

/** P2PKH scriptSig: push(DER || SIGHASH_ALL) push(compressed pubkey). */
export const createScriptSig = (
  derSignature: Uint8Array,
  publicKey: Uint8Array,
) =>
  concatBytes(
    push(concatBytes(derSignature, new Uint8Array([SIGHASH_ALL]))),
    push(publicKey),
  );
