import { SignTransactionDeviceEvent } from '@cypherock/coin-support-interfaces';
import {
  makeSignTransactionsObservable,
  mapDerivationPath,
  SignTransactionFromDevice,
} from '@cypherock/coin-support-utils';
import { assert, equalBytes } from '@cypherock/cysync-utils';
import { IAccount } from '@cypherock/db-interfaces';
import { IUnsignedTransaction, ZcashApp } from '@cypherock/sdk-app-zcash';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { base58check } from '@scure/base';
import { HDKey } from '@scure/bip32';
import { Observable } from 'rxjs';

import {
  ISignZcashTransactionParams,
  ISignZcashTransactionEvent,
  signZcashToDeviceEventMap,
} from './types';

import { ZcashError, ZcashErrorType } from '../../errors';
import { getBranchIdGrant } from '../../services';
import {
  compressPublicKey,
  createApp,
  createScriptSig,
  DEFAULT_SEQUENCE,
  getSighash,
  getTxid,
  hash160,
  IRONWOOD_ACTIONS_FOR_ONE_OUTPUT,
  IZcashTx,
  parseTransaction,
  serializeTransaction,
  transparentAddressToScript,
} from '../../utils';
import {
  buildShieldedTransaction,
  IBuildShieldedResult,
} from '../../utils/zshield';
import { IPreparedZcashTransaction } from '../transaction';

const pathIndexes = (derivationPath: string) => {
  const path = mapDerivationPath(derivationPath);
  return { change: path[3], index: path[4] };
};

/**
 * The unsigned transparent skeleton, from the prepared transaction.
 * Layout: ZIP 225 (v5) https://zips.z.cash/zip-0225, ZIP 229 (v6) https://zips.z.cash/zip-0229
 */
const createUnsignedTransaction = (
  transaction: IPreparedZcashTransaction,
): IZcashTx => ({
  version: transaction.computedData.version,
  branchId: parseInt(transaction.staticData.consensusBranchId, 16),
  lockTime: 0,
  expiryHeight: transaction.computedData.expiryHeight,
  inputs: transaction.computedData.inputs.map(input => ({
    txid: input.txId,
    vout: input.vout,
    value: input.value,
    scriptPubKey: transparentAddressToScript(input.address),
    sequence: DEFAULT_SEQUENCE,
    scriptSig: new Uint8Array(0),
  })),
  outputs: transaction.computedData.outputs.map(output => ({
    value: output.value,
    scriptPubKey: transparentAddressToScript(output.address),
  })),
});

/**
 * zshield (WASM) builds the Ironwood bundle and its proof. Check that its
 * transaction is ours plus exactly that bundle before the X1 sees it.
 */
const assertBuiltTransaction = (
  expected: IZcashTx,
  built: IZcashTx,
  result: IBuildShieldedResult,
  shieldedValue: number,
) => {
  const fail = (reason: string) =>
    new Error(`zshield: shielded transaction mismatch (${reason})`);

  assert(
    built.version === 6 &&
      built.branchId === expected.branchId &&
      built.lockTime === expected.lockTime &&
      built.expiryHeight === expected.expiryHeight,
    fail('header'),
  );
  assert(
    built.inputs.length === expected.inputs.length &&
      built.inputs.every(
        (input, i) =>
          input.txid === expected.inputs[i].txid &&
          input.vout === expected.inputs[i].vout &&
          input.sequence === expected.inputs[i].sequence &&
          input.scriptSig.length === 0,
      ),
    fail('inputs'),
  );
  assert(
    built.outputs.length === expected.outputs.length &&
      built.outputs.every(
        (output, i) =>
          output.value === expected.outputs[i].value &&
          equalBytes(output.scriptPubKey, expected.outputs[i].scriptPubKey),
      ),
    fail('transparent outputs'),
  );
  assert(
    built.ironwood?.valueBalance === -shieldedValue,
    fail('shielded amount'),
  );
  // The fee was computed for this many actions
  assert(
    built.ironwood?.actions.length === IRONWOOD_ACTIONS_FOR_ONE_OUTPUT &&
      result.ironwoodActions === IRONWOOD_ACTIONS_FOR_ONE_OUTPUT,
    fail('action count'),
  );
  assert(getTxid(built) === result.txid, fail('txid'));
  assert(
    result.sighashes.length === built.inputs.length &&
      result.sighashes.every((s, i) => s === getSighash(built, i)),
    fail('sighash'),
  );
  assert(result.shieldedOutputs.length === 1, fail('shielded outputs'));
};

const buildShielded = async (
  transaction: IPreparedZcashTransaction,
  tx: IZcashTx,
) => {
  const { shieldedOutput } = transaction.computedData;
  assert(shieldedOutput, new Error('Shielded output is missing'));

  const result = await buildShieldedTransaction({
    consensusBranchId: transaction.staticData.consensusBranchId,
    expiryHeight: tx.expiryHeight,
    inputs: tx.inputs.map(input => ({
      txid: input.txid,
      vout: input.vout,
      value: input.value,
      scriptPubKey: bytesToHex(input.scriptPubKey),
    })),
    outputs: tx.outputs.map(output => ({
      value: output.value,
      scriptPubKey: bytesToHex(output.scriptPubKey),
    })),
    shieldedOutputs: [
      {
        address: shieldedOutput.address,
        value: shieldedOutput.value,
        ...(shieldedOutput.memo ? { memo: shieldedOutput.memo } : {}),
      },
    ],
  });

  const built = parseTransaction(
    hexToBytes(result.unsignedTransaction),
    tx.inputs.map(input => input.value),
    tx.inputs.map(input => input.scriptPubKey),
  );
  assertBuiltTransaction(tx, built, result, shieldedOutput.value);

  return { built, shieldedOutput, note: result.shieldedOutputs[0] };
};

const mapToSdkTxn = (
  transaction: IPreparedZcashTransaction,
  tx: IZcashTx,
): IUnsignedTransaction => ({
  version: tx.version,
  consensusBranchId: tx.branchId,
  lockTime: tx.lockTime,
  expiryHeight: tx.expiryHeight,
  inputs: transaction.computedData.inputs.map((input, i) => {
    const { change, index } = pathIndexes(input.derivationPath);
    return {
      prevTxnId: input.txId,
      prevIndex: input.vout,
      value: input.value.toString(),
      scriptPubKey: bytesToHex(tx.inputs[i].scriptPubKey),
      changeIndex: change,
      addressIndex: index,
    };
  }),
  outputs: transaction.computedData.outputs.map((output, i) => ({
    value: output.value.toString(),
    scriptPubKey: bytesToHex(tx.outputs[i].scriptPubKey),
    isChange: Boolean(output.derivationPath),
    ...(output.derivationPath
      ? { changesIndex: pathIndexes(output.derivationPath).index }
      : {}),
  })),
});

/** Compressed public keys of the inputs, derived from the account xpub. */
const getInputPublicKeys = (
  account: IAccount,
  transaction: IPreparedZcashTransaction,
) => {
  const xpub = account.xpubOrAddress;
  // Accept whatever version bytes the device used for the xpub
  const version = new DataView(
    base58check(sha256).decode(xpub).buffer,
  ).getUint32(0);
  const accountKey = HDKey.fromExtendedKey(xpub, {
    public: version,
    private: 0,
  });

  return transaction.computedData.inputs.map(input => {
    const { change, index } = pathIndexes(input.derivationPath);
    const { publicKey } = accountKey.deriveChild(change).deriveChild(index);
    assert(publicKey, new Error('Could not derive input public key'));
    return compressPublicKey(publicKey);
  });
};

const signTransactionFromDevice: SignTransactionFromDevice<
  ZcashApp,
  string
> = async params => {
  const { app, observer, account } = params;
  const transaction = params.transaction as IPreparedZcashTransaction;

  const events: Record<SignTransactionDeviceEvent, boolean | undefined> =
    {} as any;

  let tx = createUnsignedTransaction(transaction);
  const publicKeys = getInputPublicKeys(account, transaction);
  tx.inputs.forEach((input, i) =>
    assert(
      equalBytes(input.scriptPubKey.slice(3, 23), hash160(publicKeys[i])),
      new Error('Input address does not belong to this account'),
    ),
  );

  const sdkTxn = mapToSdkTxn(transaction, tx);

  if (tx.version === 6) {
    // zshield adds the Ironwood bundle (ZIP 229 v6); we re-check its ZIP 244 txid and sighashes
    // zshield error or a result that fails our checks: same dialog, cause kept
    const { built, shieldedOutput, note } = await buildShielded(
      transaction,
      tx,
    ).catch(error => {
      throw new ZcashError(
        ZcashErrorType.SHIELDED_BUILD_FAILED,
        `Could not build the shielded transaction: ${
          (error as Error)?.message ?? error
        }`,
        error,
      );
    });
    tx = built;
    sdkTxn.shieldedOutputs = [
      {
        address: shieldedOutput.address,
        value: shieldedOutput.value.toString(),
        rseed: note.rseed,
        actionIndex: note.actionIndex,
      },
    ];
    sdkTxn.ironwoodBundle = bytesToHex(built.ironwoodRaw ?? new Uint8Array(0));
  }

  const txid = getTxid(tx);

  const { signatures } = await app.signTxn({
    walletId: hexToUint8Array(account.walletId),
    derivationPath: mapDerivationPath(account.derivationPath),
    txn: sdkTxn,
    // X1 signs only for a branch id the server signed with this session's nonce
    getBranchIdSignature: async (nonce, keyIndex) => {
      try {
        const signature = await getBranchIdGrant({
          nonce: bytesToHex(nonce),
          // the id the transaction (and the v6 Ironwood bundle) was built with
          consensusBranchId: transaction.staticData.consensusBranchId,
          serverKeyIndex: keyIndex,
        });
        return hexToUint8Array(signature);
      } catch (error: any) {
        // the network moved to a new branch after this send was prepared
        if (error?.response?.status === 409) {
          throw new ZcashError(
            ZcashErrorType.NETWORK_UPGRADED,
            'Zcash network upgraded, prepare the send again',
          );
        }
        throw error;
      }
    },
    onEvent: event => {
      const deviceEvent = signZcashToDeviceEventMap[event];
      if (deviceEvent !== undefined) {
        events[deviceEvent] = true;
      }

      observer.next({ type: 'Device', device: { isDone: false, events } });
    },
  });

  observer.next({ type: 'Device', device: { isDone: true, events } });

  assert(
    signatures.length === tx.inputs.length,
    new Error('Device returned the wrong number of signatures'),
  );
  tx.inputs.forEach((input, i) => {
    // eslint-disable-next-line no-param-reassign
    input.scriptSig = createScriptSig(hexToBytes(signatures[i]), publicKeys[i]);
  });
  // scriptSigs are not part of the v5/v6 txid (ZIP 244)
  assert(getTxid(tx) === txid, new Error('Transaction id changed on signing'));

  return bytesToHex(serializeTransaction(tx));
};

export const signTransaction = (
  params: ISignZcashTransactionParams,
): Observable<ISignZcashTransactionEvent> =>
  makeSignTransactionsObservable<ZcashApp, ISignZcashTransactionEvent, string>({
    ...params,
    signTransactionFromDevice,
    createApp,
  });
