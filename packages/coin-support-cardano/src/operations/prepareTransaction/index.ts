import { getAccountAndCoin } from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';

import { IPrepareCardanoTransactionParams } from './types';

import { getTip, getUtxos, ICardanoUtxo } from '../../services';
import {
  estimateFee,
  getMinUtxoLovelace,
  ICardanoFeeParams,
  ICardanoTxOutput,
} from '../../utils';
import { IPreparedCardanoTransaction } from '../transaction';
import { validateAddress } from '../validateAddress';

/* transaction is valid for ~2 hours (1 slot = 1 second) */
const TTL_SLOTS = 2 * 60 * 60;

/*
 * Keeps send-all transactions well below the 16 KiB max tx size
 * (each input adds ~37 bytes).
 */
const MAX_INPUTS = 200;

/* widest uint encoding, so fee estimates are an upper bound */
const MAX_UINT64 = '18446744073709551615';

const ZERO = BigInt(0);

const sum = (utxos: ICardanoUtxo[]) =>
  utxos.reduce((acc, u) => acc + BigInt(u.lovelace), ZERO);

const parseLovelace = (amount: string | undefined) => {
  try {
    // BigInt('') === 0, so an empty amount is handled too
    const value = BigInt(amount ?? '0');
    return value > ZERO ? value : ZERO;
  } catch {
    return ZERO;
  }
};

interface ISelection {
  inputs: ICardanoUtxo[];
  fee: bigint;
  change: bigint;
}

/**
 * Largest-first selection. For each candidate input set:
 *  1. try with a change output (change must meet the min UTxO)
 *  2. otherwise try without change, giving the dust to the fee
 */
const selectInputs = (params: {
  utxos: ICardanoUtxo[];
  amount: bigint;
  destination: string;
  changeAddress: string;
  feeParams: ICardanoFeeParams;
  ttl: number;
}): ISelection | undefined => {
  const { utxos, amount, destination, changeAddress, feeParams, ttl } = params;

  const recipient: ICardanoTxOutput = {
    address: destination,
    lovelace: amount.toString(),
  };
  const minChange = getMinUtxoLovelace(feeParams, changeAddress);

  for (let count = 1; count <= Math.min(utxos.length, MAX_INPUTS); count += 1) {
    const inputs = utxos.slice(0, count);
    const total = sum(inputs);

    const feeWithChange = estimateFee(
      feeParams,
      inputs,
      [recipient, { address: changeAddress, lovelace: MAX_UINT64 }],
      ttl,
    );
    const change = total - amount - feeWithChange;
    if (change >= minChange) {
      return { inputs, fee: feeWithChange, change };
    }

    const feeWithoutChange = estimateFee(feeParams, inputs, [recipient], ttl);
    const leftover = total - amount - feeWithoutChange;
    if (leftover >= ZERO) {
      return { inputs, fee: feeWithoutChange + leftover, change: ZERO };
    }
  }

  return undefined;
};

export const prepareTransaction = async (
  params: IPrepareCardanoTransactionParams,
): Promise<IPreparedCardanoTransaction> => {
  const { accountId, db, txn } = params;
  const { account, coin } = await getAccountAndCoin(
    db,
    cardanoCoinList,
    accountId,
  );

  assert(
    txn.userInputs.outputs.length === 1,
    new Error('Cardano transaction requires exactly 1 output'),
  );

  const { network } = coin;
  const feeParams = txn.staticData.params;
  const output = txn.userInputs.outputs[0];
  const changeAddress = account.xpubOrAddress;

  const isValidAddress =
    !!output.address &&
    validateAddress({ address: output.address, coinId: coin.id });

  const result: IPreparedCardanoTransaction = {
    ...txn,
    validation: {
      outputs: [isValidAddress],
      hasEnoughBalance: true,
      isValidFee: true,
      ownOutputAddressNotAllowed: [output.address === changeAddress],
      zeroAmountNotAllowed: false,
      amountBelowMinimum: [false],
    },
    computedData: {
      inputs: [],
      outputs: [],
      fee: '0',
      changeAmount: '0',
      ttl: 0,
      minOutputAmount: '0',
    },
  };

  if (!isValidAddress) return result;

  const minOutput = getMinUtxoLovelace(feeParams, output.address);
  result.computedData.minOutputAmount = minOutput.toString();

  const [{ utxos }, tip] = await Promise.all([
    getUtxos(changeAddress, network),
    getTip(network),
  ]);
  const ttl = tip.slot + TTL_SLOTS;
  result.computedData.ttl = ttl;

  // the X1 can't sign outputs carrying native tokens, so only ADA-only
  // UTxOs are spendable
  const spendable = utxos
    .filter(u => u.assets.length === 0)
    .sort((a, b) => {
      const diff = BigInt(b.lovelace) - BigInt(a.lovelace);
      if (diff === ZERO) return 0;
      return diff > ZERO ? 1 : -1;
    });

  if (txn.userInputs.isSendAll) {
    const inputs = spendable.slice(0, MAX_INPUTS);
    const fee = estimateFee(
      feeParams,
      inputs,
      [{ address: output.address, lovelace: MAX_UINT64 }],
      ttl,
    );
    const total = sum(inputs);
    const amount = total > fee ? total - fee : ZERO;

    // reflect the computed max so it is shown (and editable) as the amount
    output.amount = amount.toString();

    result.validation.zeroAmountNotAllowed = amount === ZERO;
    result.validation.amountBelowMinimum = [
      amount > ZERO && amount < minOutput,
    ];
    result.validation.hasEnoughBalance = amount >= minOutput;
    result.computedData = {
      ...result.computedData,
      inputs,
      outputs: [{ address: output.address, lovelace: amount.toString() }],
      fee: fee.toString(),
      changeAmount: '0',
    };
    return result;
  }

  const amount = parseLovelace(output.amount);
  result.validation.zeroAmountNotAllowed = amount === ZERO;
  result.validation.amountBelowMinimum = [amount > ZERO && amount < minOutput];

  if (amount === ZERO) return result;

  const selection = selectInputs({
    utxos: spendable,
    amount,
    destination: output.address,
    changeAddress,
    feeParams,
    ttl,
  });

  if (!selection) {
    result.validation.hasEnoughBalance = false;
    return result;
  }

  const outputs: ICardanoTxOutput[] = [
    { address: output.address, lovelace: amount.toString() },
  ];
  if (selection.change > ZERO) {
    outputs.push({
      address: changeAddress,
      lovelace: selection.change.toString(),
    });
  }

  result.computedData = {
    ...result.computedData,
    inputs: selection.inputs,
    outputs,
    fee: selection.fee.toString(),
    changeAmount: selection.change.toString(),
  };

  return result;
};
