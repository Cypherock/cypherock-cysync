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
  const { fromAddress } = computedData;

  const accountXpub = (account as ICardanoAccount).extraData?.xpub;

  assert(fromAddress, new Error('Transaction has no input address'));
  assert(accountXpub, new Error('Cardano account has no xpub'));
  // checked against the account xpub, so a stale or tampered transaction
  // can't make the device sign for a key of another account
  assert(
    deriveAccountPublicKey(
      accountXpub,
      fromAddress.chain,
      fromAddress.index,
    ) === fromAddress.publicKey,
    new Error('Input address does not belong to the account'),
  );
  const publicKeyHex = fromAddress.publicKey;
  assert(
    computedData.inputs.length > 0 && computedData.outputs.length > 0,
    new Error('Transaction has not been prepared'),
  );

  const body = encodeTransactionBody({
    inputs: computedData.inputs,
    outputs: computedData.outputs,
    fee: computedData.fee,
    ttl: computedData.ttl,
  });

  const events: Record<SignTransactionDeviceEvent, boolean | undefined> =
    {} as any;

  // only the transaction body is sent; the device hashes and signs it
  const { signature } = await app.signTxn({
    walletId: hexToUint8Array(account.walletId),
    derivationPath: mapDerivationPath(
      `${account.derivationPath}/${fromAddress.chain}/${fromAddress.index}`,
    ),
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

  assert(signature, new Error('Failed to sign transaction'));
  assert(
    verifySignature({ body, publicKeyHex, signatureHex: signature }),
    new Error('Signature from device does not verify against account key'),
  );

  return encodeSignedTransaction({
    body,
    publicKeyHex,
    signatureHex: signature,
  });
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
