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

type Utxo = ReturnType<typeof mapUtxo>;
type FeeFor = (inputCount: number, outputCount: number) => number;

// Largest coins first; send all spends every coin and pays the rest
const selectCoins = (params: {
  utxos: Utxo[];
  amount: number;
  isSendAll: boolean;
  recipientOutputCount: number;
  feeFor: FeeFor;
}) => {
  const { amount, isSendAll, recipientOutputCount, feeFor } = params;
  const utxos = [...params.utxos].sort((a, b) => b.value - a.value);

  if (isSendAll) {
    const total = utxos.reduce((sum, u) => sum + u.value, 0);
    const fee = feeFor(utxos.length, recipientOutputCount);
    return { inputs: utxos, total, fee, amount: Math.max(total - fee, 0) };
  }

  const inputs: Utxo[] = [];
  let total = 0;
  let fee = 0;
  for (const utxo of utxos) {
    inputs.push(utxo);
    total += utxo.value;
    // assume a change output
    fee = feeFor(inputs.length, recipientOutputCount + 1);
    if (total >= amount + fee) break;
  }
  return { inputs, total, fee, amount };
};

type UserOutputs = IPreparedZcashTransaction['userInputs']['outputs'];

// A u1 recipient makes a v6 transaction with one shielded output, so it
// cannot be combined with other recipients
const validateOutputs = (userOutputs: UserOutputs, coinId: string) =>
  userOutputs.map(
    output =>
      !output.address ||
      (validateAddress({ address: output.address, coinId }) &&
        (userOutputs.length === 1 || !isShieldedAddress(output.address))),
  );

const getAmountValidation = (params: {
  userOutputs: UserOutputs;
  isSendAll: boolean;
  isShielded: boolean;
  amount: number;
  inputs: Utxo[];
  total: number;
  fee: number;
}) => {
  const { userOutputs, isSendAll, isShielded, amount, inputs, total, fee } =
    params;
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
  return {
    isNotOverDustThreshold,
    zeroAmountNotAllowed,
    hasEnoughBalance,
    // Change only when a real amount is sent and the rest comes back
    hasChange: hasEnoughBalance && !isSendAll && !isAmountEmpty,
  };
};

// Change below dust goes to the fee
const getChangeAndFee = (change: number, fee: number) =>
  change > 0 && change < DUST_THRESHOLD
    ? { change: 0, fee: fee + change }
    : { change, fee };

// u1 recipient: v6 with one shielded output; only then is a memo sent
const getShieldedInput = (txn: IPreparedZcashTransaction) => {
  const { outputs } = txn.userInputs;
  const isShielded =
    outputs.length === 1 && isShieldedAddress(outputs[0].address);
  const memo = isShielded ? txn.userInputs.memo : undefined;
  return {
    isShielded,
    memo,
    isMemoTooLong: utf8ToBytes(memo ?? '').length > MAX_MEMO_BYTES,
    ironwoodActions: isShielded ? IRONWOOD_ACTIONS_FOR_ONE_OUTPUT : 0,
  };
};

// Transparent outputs: recipients (v5 only) and change to the first unused
// internal address
const buildOutputs = async (params: {
  account: Parameters<typeof getFirstUnusedAddress>[0];
  userOutputs: UserOutputs;
  isShielded: boolean;
  change: number;
}): Promise<IPreparedZcashTransactionOutput[]> => {
  const { account, userOutputs, isShielded, change } = params;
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
  return outputs;
};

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

  const { isShielded, memo, isMemoTooLong, ironwoodActions } =
    getShieldedInput(txn);
  // ZIP 317 https://zips.z.cash/zip-0317
  const feeFor: FeeFor = (inputCount, outputCount) =>
    getZip317Fee({
      marginalFee: txn.staticData.marginalFee,
      graceActions: txn.staticData.graceActions,
      inputCount,
      outputCount,
      ironwoodActions,
    });

  const selection = selectCoins({
    utxos: txn.staticData.utxos.map(mapUtxo),
    amount: userOutputs.reduce((sum, o) => sum + toAmount(o.amount), 0),
    isSendAll,
    recipientOutputCount: isShielded ? 0 : userOutputs.length,
    feeFor,
  });
  const { inputs, total, amount } = selection;
  if (isSendAll && userOutputs.length > 0) {
    userOutputs[0].amount = amount.toString();
  }

  const amountValidation = getAmountValidation({
    userOutputs,
    isSendAll,
    isShielded,
    amount,
    inputs,
    total,
    fee: selection.fee,
  });
  const { hasEnoughBalance, hasChange } = amountValidation;
  const { change, fee } = getChangeAndFee(
    hasChange ? total - amount - selection.fee : 0,
    selection.fee,
  );

  const outputs = await buildOutputs({
    account,
    userOutputs,
    isShielded,
    change,
  });

  return {
    ...txn,
    validation: {
      outputs: validateOutputs(userOutputs, coin.id),
      hasEnoughBalance,
      isValidFee: fee > 0,
      isNotOverDustThreshold: amountValidation.isNotOverDustThreshold,
      ownOutputAddressNotAllowed: [],
      zeroAmountNotAllowed: amountValidation.zeroAmountNotAllowed,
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
