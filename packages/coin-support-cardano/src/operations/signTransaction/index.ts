import { SignTransactionDeviceEvent } from '@cypherock/coin-support-interfaces';
import {
  makeSignTransactionsObservable,
  mapDerivationPath,
  SignTransactionFromDevice,
} from '@cypherock/coin-support-utils';
import { assert } from '@cypherock/cysync-utils';
import { CardanoApp } from '@cypherock/sdk-app-cardano';
import { hexToUint8Array, uint8ArrayToHex } from '@cypherock/sdk-utils';
import { Observable } from 'rxjs';

import {
  ISignCardanoTransactionEvent,
  ISignCardanoTransactionParams,
  signTransactionEventMap,
} from './types';

import {
  createApp,
  deriveAccountPublicKey,
  encodeSignedTransaction,
  encodeTransactionBody,
  verifySignature,
  getDeviceDerivationScheme,
} from '../../utils';
import { IPreparedCardanoTransaction } from '../transaction';
import { ICardanoAccount } from '../types';

const signTransactionFromDevice: SignTransactionFromDevice<
  CardanoApp,
  string
> = async params => {
  const { app, observer, transaction, account } = params;
  const { computedData } = transaction as IPreparedCardanoTransaction;
  const { signers } = computedData;

  const accountXpub = (account as ICardanoAccount).extraData?.xpub;

  assert(accountXpub, new Error('Cardano account has no xpub'));
  assert(signers.length > 0, new Error('Transaction has no signing address'));
  // checked against the account xpub, so a stale or tampered transaction
  // can't make the device sign for a key of another account
  for (const signer of signers) {
    assert(
      deriveAccountPublicKey(accountXpub, signer.chain, signer.index) ===
        signer.publicKey,
      new Error('Input address does not belong to the account'),
    );
  }
  assert(
    computedData.inputs.length > 0 && computedData.outputs.length > 0,
    new Error('Transaction has not been prepared'),
  );

  const { change } = computedData;
  const changeOutputIndex = change
    ? computedData.outputs.findIndex(o => o.address === change.address)
    : -1;
  if (change) {
    assert(
      changeOutputIndex >= 0 &&
        deriveAccountPublicKey(accountXpub, change.chain, change.index) ===
          change.publicKey,
      new Error('Change output does not belong to the account'),
    );
  }

  const body = encodeTransactionBody({
    inputs: computedData.inputs,
    outputs: computedData.outputs,
    fee: computedData.fee,
    ttl: computedData.ttl,
  });

  const events: Record<SignTransactionDeviceEvent, boolean | undefined> =
    {} as any;

  // only the transaction body is sent; the device hashes and signs it once
  // per signing address
  const { signatures } = await app.signTxn({
    walletId: hexToUint8Array(account.walletId),
    derivationPaths: signers.map(signer =>
      mapDerivationPath(
        `${account.derivationPath}/${signer.chain}/${signer.index}`,
      ),
    ),
    change: change
      ? {
          outputIndex: changeOutputIndex,
          path: mapDerivationPath(
            `${account.derivationPath}/${change.chain}/${change.index}`,
          ),
        }
      : undefined,
    derivationScheme: getDeviceDerivationScheme(account.derivationScheme),
    txn: { txnDataHex: uint8ArrayToHex(body) },
    onEvent: event => {
      const deviceEvent = signTransactionEventMap[event];
      if (deviceEvent !== undefined) {
        events[deviceEvent] = true;
      }

      observer.next({ type: 'Device', device: { isDone: false, events } });
    },
  });

  observer.next({ type: 'Device', device: { isDone: true, events } });

  assert(
    signatures.length === signers.length,
    new Error('Device returned the wrong number of signatures'),
  );
  const witnesses = signers.map((signer, i) => ({
    publicKeyHex: signer.publicKey,
    signatureHex: signatures[i],
  }));
  for (const witness of witnesses) {
    assert(
      verifySignature({ body, ...witness }),
      new Error('Signature from device does not verify against account key'),
    );
  }

  return encodeSignedTransaction({ body, witnesses });
};

export const signTransaction = (
  params: ISignCardanoTransactionParams,
): Observable<ISignCardanoTransactionEvent> =>
  makeSignTransactionsObservable<
    CardanoApp,
    ISignCardanoTransactionEvent,
    string
  >({
    ...params,
    signTransactionFromDevice,
    createApp,
  });
