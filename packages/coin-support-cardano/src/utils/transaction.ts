import { hexToUint8Array, uint8ArrayToHex } from '@cypherock/sdk-utils';
import { ed25519 } from '@noble/curves/ed25519';
import { blake2b } from '@noble/hashes/blake2b';

import { addressToBytes } from './address';
import { cbor, CborValue, encodeCbor } from './cbor';

/** Input / output shapes used to build a transaction (amounts in lovelace) */
export interface ICardanoTxInput {
  txHash: string;
  outputIndex: number;
  lovelace: string;
}

export interface ICardanoTxOutput {
  address: string;
  lovelace: string;
}

export interface ICardanoFeeParams {
  minFeeA: string;
  minFeeB: string;
  coinsPerUtxoByte: string;
}

/* CBOR tag for sets (Conway); inputs are encoded as a tagged set:
 * https://github.com/IntersectMBO/cardano-ledger/blob/9ef91412eec246062fa811513bc7e3f5d472c0fb/eras/conway/impl/cddl/data/conway.cddl#L130 */
const SET_TAG = 258;

/* one vkey witness: 82 5820 <32 byte vkey> 5840 <64 byte signature> */
const VKEY_WITNESS_SIZE = 1 + 2 + 32 + 2 + 64;

/* witness set: a1 00 <array header> <vkey witnesses> */
const getWitnessSetSize = (witnessCount: number) =>
  1 + 1 + (witnessCount < 24 ? 1 : 2) + witnessCount * VKEY_WITNESS_SIZE;
/* full tx = 84 <body> <witness set> f5 f6 */
const TX_ENVELOPE_OVERHEAD = 1 + 2;

/* Babbage+: min lovelace = (160 + |serialized output|) * coinsPerUtxoByte,
 * https://cips.cardano.org/cip/CIP-0055 */
const UTXO_ENTRY_OVERHEAD = 160;

/* fee placeholder with the widest encoding a real fee can have (5 bytes) */
const FEE_PLACEHOLDER = '4294967295';

const sortInputs = (inputs: ICardanoTxInput[]) =>
  [...inputs].sort((a, b) =>
    a.txHash === b.txHash
      ? a.outputIndex - b.outputIndex
      : a.txHash.localeCompare(b.txHash),
  );

const encodeOutput = (output: ICardanoTxOutput): CborValue =>
  // legacy array format: the only output format the X1 firmware accepts
  cbor.array([
    cbor.bytes(addressToBytes(output.address)),
    cbor.uint(output.lovelace),
  ]);

/**
 * Transaction body: { 0: inputs, 1: outputs, 2: fee, 3: ttl }
 * The X1 firmware accepts these keys only, see cardano_txn_parser.h.
 * transaction_body: https://github.com/IntersectMBO/cardano-ledger/blob/9ef91412eec246062fa811513bc7e3f5d472c0fb/eras/conway/impl/cddl/data/conway.cddl#L107-L128
 */
export const encodeTransactionBody = (params: {
  inputs: ICardanoTxInput[];
  outputs: ICardanoTxOutput[];
  fee: string;
  ttl: number;
}): Uint8Array =>
  encodeCbor(
    cbor.map([
      [
        cbor.uint(0),
        cbor.tag(
          SET_TAG,
          cbor.array(
            sortInputs(params.inputs).map(i =>
              cbor.array([
                cbor.bytes(hexToUint8Array(i.txHash)),
                cbor.uint(i.outputIndex),
              ]),
            ),
          ),
        ),
      ],
      [cbor.uint(1), cbor.array(params.outputs.map(encodeOutput))],
      [cbor.uint(2), cbor.uint(params.fee)],
      [cbor.uint(3), cbor.uint(params.ttl)],
    ]),
  );

/**
 * Transaction id = blake2b-256(body); this is what the device signs.
 * https://github.com/IntersectMBO/cardano-ledger/blob/9ef91412eec246062fa811513bc7e3f5d472c0fb/eras/conway/impl/cddl/data/conway.cddl#L134
 */
export const getTransactionHash = (body: Uint8Array) =>
  blake2b(body, { dkLen: 32 });

export interface ICardanoWitness {
  publicKeyHex: string;
  signatureHex: string;
}

/**
 * [body, { 0: [[vkey, signature], ...] }, true, null]
 * transaction_witness_set and vkeywitness:
 * https://github.com/IntersectMBO/cardano-ledger/blob/9ef91412eec246062fa811513bc7e3f5d472c0fb/eras/conway/impl/cddl/data/conway.cddl#L760
 */
export const encodeSignedTransaction = (params: {
  body: Uint8Array;
  witnesses: ICardanoWitness[];
}): string =>
  uint8ArrayToHex(
    encodeCbor(
      cbor.array([
        cbor.raw(params.body),
        cbor.map([
          [
            cbor.uint(0),
            cbor.array(
              params.witnesses.map(w =>
                cbor.array([
                  cbor.bytes(hexToUint8Array(w.publicKeyHex)),
                  cbor.bytes(hexToUint8Array(w.signatureHex)),
                ]),
              ),
            ),
          ],
        ]),
        cbor.true(),
        cbor.null(),
      ]),
    ),
  );

export const verifySignature = (params: {
  body: Uint8Array;
  publicKeyHex: string;
  signatureHex: string;
}) => {
  try {
    return ed25519.verify(
      hexToUint8Array(params.signatureHex),
      getTransactionHash(params.body),
      hexToUint8Array(params.publicKeyHex),
    );
  } catch {
    return false;
  }
};

/**
 * fee = minFeeA * size + minFeeB, for a tx signed by `signerCount` keys.
 * minFeeA and minFeeB: https://cips.cardano.org/cip/CIP-0009
 */
export const estimateFee = (
  feeParams: ICardanoFeeParams,
  inputs: ICardanoTxInput[],
  outputs: ICardanoTxOutput[],
  ttl: number,
  signerCount = 1,
): bigint => {
  const bodySize = encodeTransactionBody({
    inputs,
    outputs,
    fee: FEE_PLACEHOLDER,
    ttl,
  }).length;
  const txSize =
    bodySize + getWitnessSetSize(signerCount) + TX_ENVELOPE_OVERHEAD;

  return BigInt(feeParams.minFeeA) * BigInt(txSize) + BigInt(feeParams.minFeeB);
};

/** Minimum lovelace an ADA-only output to `address` must carry */
export const getMinUtxoLovelace = (
  feeParams: ICardanoFeeParams,
  address: string,
): bigint => {
  // size with the widest coin encoding (9 bytes) as an upper bound
  const outputSize = encodeCbor(
    encodeOutput({ address, lovelace: '18446744073709551615' }),
  ).length;
  return (
    BigInt(UTXO_ENTRY_OVERHEAD + outputSize) *
    BigInt(feeParams.coinsPerUtxoByte)
  );
};
