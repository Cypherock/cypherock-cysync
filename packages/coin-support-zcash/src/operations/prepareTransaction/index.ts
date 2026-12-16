import { getAccountAndCoin } from '@cypherock/coin-support-utils';
import { zcashCoinList } from '@cypherock/coins';

import { IPrepareZcashTransactionParams } from './types';

import { getFirstUnusedAddress, IUtxo } from '../../services';
import {
  DUST_THRESHOLD,
  EXPIRY_DELTA,
  getZip317Fee,
  IRONWOOD_ACTIONS_FOR_ONE_OUTPUT,
  isShieldedAddress,
  MAX_MEMO_BYTES,
  utf8ToBytes,
} from '../../zcash';
import {
  IPreparedZcashTransaction,
  IPreparedZcashTransactionOutput,
} from '../transaction';
import { validateAddress } from '../validateAddress';

const mapUtxo = (utxo: IUtxo) => ({
  address: utxo.address,
  txId: utxo.txid,
  vout: utxo.vout,
  value: parseInt(utxo.value, 10),
  block_height: utxo.height,
  confirmations: utxo.confirmations,
  derivationPath: utxo.path,
});

const toAmount = (amount?: string) => (amount ? parseInt(amount, 10) : 0);
// Amounts are whole zatoshi: digits only, above zero
const isInvalidAmount = (amount?: string) =>
  Boolean(amount) && !(/^\d+$/.test(amount as string) && toAmount(amount) > 0);

export const prepareTransaction = async (
  params: IPrepareZcashTransactionParams,
): Promise<IPreparedZcashTransaction> => {
  const { accountId, db, txn } = params;
  const { account, coin } = await getAccountAndCoin(
    db,
    zcashCoinList,
    accountId,
  );

  // Send all requires only 1 output
  if (txn.userInputs.isSendAll && txn.userInputs.outputs.length > 1) {
    txn.userInputs.outputs = txn.userInputs.outputs.slice(0, 1);
  }
  const { outputs: userOutputs, isSendAll } = txn.userInputs;

  // A u1 recipient makes a v6 transaction with one shielded output, so it
  // cannot be combined with other recipients
  const isShielded =
    userOutputs.length === 1 && isShieldedAddress(userOutputs[0].address);
  const outputValidation = userOutputs.map(
    output =>
      !output.address ||
      (validateAddress({ address: output.address, coinId: coin.id }) &&
        (userOutputs.length === 1 || !isShieldedAddress(output.address))),
  );
  const memo = isShielded ? txn.userInputs.memo : undefined;
  const isMemoTooLong = Boolean(
    memo && utf8ToBytes(memo).length > MAX_MEMO_BYTES,
  );

  const ironwoodActions = isShielded ? IRONWOOD_ACTIONS_FOR_ONE_OUTPUT : 0;
  const recipientOutputCount = isShielded ? 0 : userOutputs.length;
  // ZIP 317 https://zips.z.cash/zip-0317
  const feeFor = (inputCount: number, outputCount: number) =>
    getZip317Fee({
      marginalFee: txn.staticData.marginalFee,
      graceActions: txn.staticData.graceActions,
      inputCount,
      outputCount,
      ironwoodActions,
    });

  // Largest coins first
  const utxos = [...txn.staticData.utxos]
    .map(mapUtxo)
    .sort((a, b) => b.value - a.value);

  let inputs: typeof utxos = [];
  let total = 0;
  let fee = 0;
  let amount = userOutputs.reduce((sum, o) => sum + toAmount(o.amount), 0);

  if (isSendAll) {
    inputs = utxos;
    total = utxos.reduce((sum, u) => sum + u.value, 0);
    fee = feeFor(inputs.length, recipientOutputCount);
    amount = Math.max(total - fee, 0);
    if (userOutputs.length > 0) userOutputs[0].amount = amount.toString();
  } else {
    for (const utxo of utxos) {
      inputs.push(utxo);
      total += utxo.value;
      // assume a change output
      fee = feeFor(inputs.length, recipientOutputCount + 1);
      if (total >= amount + fee) break;
    }
  }

  // After send all has set the final amount
  const isNotOverDustThreshold = userOutputs.map(
    output =>
      !isShielded &&
      Boolean(output.amount) &&
      toAmount(output.amount) < DUST_THRESHOLD,
  );

  const zeroAmountNotAllowed =
    !isSendAll && userOutputs.some(o => isInvalidAmount(o.amount));
  // An empty amount is not a balance error, like btc
  const isAmountEmpty = !isSendAll && amount === 0;
  const hasEnoughBalance =
    !zeroAmountNotAllowed &&
    (isAmountEmpty ||
      (inputs.length > 0 && amount > 0 && total >= amount + fee));

  let change =
    hasEnoughBalance && !isSendAll && !isAmountEmpty ? total - amount - fee : 0;
  if (change > 0 && change < DUST_THRESHOLD) {
    fee += change;
    change = 0;
  }

  const outputs: IPreparedZcashTransactionOutput[] = isShielded
    ? []
    : userOutputs.map(o => ({ address: o.address, value: toAmount(o.amount) }));

  if (change > 0) {
    const changeAddress = await getFirstUnusedAddress(account, 'internal');
    outputs.push({
      address: changeAddress.address,
      value: change,
      derivationPath: changeAddress.derivationPath,
    });
  }

  return {
    ...txn,
    validation: {
      outputs: outputValidation,
      hasEnoughBalance,
      isValidFee: fee > 0,
      isNotOverDustThreshold,
      ownOutputAddressNotAllowed: [],
      zeroAmountNotAllowed,
      isMemoTooLong,
    },
    computedData: {
      // u1 needs v6 (ZIP 229) for the Ironwood output, else v5 (ZIP 225)
      version: isShielded ? 6 : 5,
      inputs: hasEnoughBalance ? inputs : [],
      outputs,
      shieldedOutput: isShielded
        ? { address: userOutputs[0].address, value: amount, memo }
        : undefined,
      fee,
      expiryHeight: txn.staticData.blockHeight + EXPIRY_DELTA,
    },
  };
};
