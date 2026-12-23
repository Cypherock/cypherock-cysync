import { webcrypto } from 'crypto';

import { describe, expect, test } from '@jest/globals';
import { hexToBytes } from '@noble/hashes/utils';

import v6Unsigned from './__fixtures__/v6Unsigned.json';
import { T1_0_0 } from './__helpers__';

import {
  getSighash,
  getTxid,
  parseTransaction,
} from '../src/utils/transaction';
import {
  buildShieldedTransaction,
  IBuildShieldedParams,
  setZshieldRunner,
} from '../src/utils/zshield';
import { createZshieldRunner } from '../src/utils/zshield/runtime';

// The real WASM in this thread, as the CLI would run it
setZshieldRunner(
  createZshieldRunner(bytes => {
    webcrypto.getRandomValues(bytes);
  }),
);

// Proving takes 10 to 20 s in WASM
const PROVING_TIMEOUT = 120000;

const params = (consensusBranchId: string): IBuildShieldedParams => ({
  consensusBranchId,
  expiryHeight: v6Unsigned.expiry_height,
  inputs: v6Unsigned.inputs.map(input => ({
    txid: input.txid,
    vout: input.vout,
    value: input.value,
    scriptPubKey: input.script_pubkey,
  })),
  outputs: v6Unsigned.outputs.map(output => ({
    value: output.value,
    scriptPubKey: output.script_pubkey,
  })),
  shieldedOutputs: [
    {
      address: v6Unsigned.shielded.address,
      value: v6Unsigned.shielded.value,
      memo: 'zshield test',
    },
  ],
});

describe('zshield (WASM)', () => {
  // 42e13092: the crate knows it and zshield compares its hashes with the crate's.
  // 12345678: unknown to the crate, the branch id is used as a plain number.
  test.each(['42e13092', '12345678'])(
    'builds a v6 transaction that passes our checks (branch id %s)',
    async branchId => {
      const request = params(branchId);
      const result = await buildShieldedTransaction(request);
      const tx = parseTransaction(
        hexToBytes(result.unsignedTransaction),
        request.inputs.map(input => input.value),
        request.inputs.map(input => hexToBytes(input.scriptPubKey)),
      );

      expect(tx.version).toBe(6);
      expect(tx.branchId).toBe(parseInt(branchId, 16));
      expect(getTxid(tx)).toBe(result.txid);
      expect(result.sighashes).toEqual(
        request.inputs.map((_, i) => getSighash(tx, i)),
      );
      expect(tx.ironwood?.valueBalance).toBe(-request.shieldedOutputs[0].value);
      expect(tx.ironwood?.actions).toHaveLength(result.ironwoodActions);
      expect(result.shieldedOutputs).toHaveLength(1);
      expect(result.shieldedOutputs[0].rseed).toMatch(/^[0-9a-f]{64}$/);
    },
    PROVING_TIMEOUT,
  );

  test('rejects a bad branch id', async () => {
    await expect(buildShieldedTransaction(params('zz'))).rejects.toThrow(
      'bad branch id',
    );
  });

  test('rejects a t1 as the shielded recipient, without quoting it', async () => {
    const request = params('42e13092');
    request.shieldedOutputs[0].address = T1_0_0;
    await expect(buildShieldedTransaction(request)).rejects.toThrow(
      /^not a unified address$/,
    );
  });
});
