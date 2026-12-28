import { getAccountAndCoin } from '@cypherock/coin-support-utils';
import { cardanoCoinList } from '@cypherock/coins';
import { assert } from '@cypherock/cysync-utils';

import { IPrepareCardanoTransactionParams } from './types';

import { getTip } from '../../services';
import {
  estimateFee,
  getFirstExternalAddress,
  getMinUtxoLovelace,
  getNextChangeAddress,
  ICardanoFeeParams,
  ICardanoTxOutput,
} from '../../utils';
import {
  fetchAccountState,
  getSigners,
  getSpendableUtxos,
  ICardanoSpendableUtxo,
  isSingleAddressMode,
} from '../accountState';
import { IPreparedCardanoTransaction } from '../transaction';
import { ICardanoAccount } from '../types';
import { validateAddress } from '../validateAddress';

/* transaction is valid for ~2 hours (1 slot = 1 second) */
const TTL_SLOTS = 2 * 60 * 60;

/*
 * Keeps send-all transactions well below the 16 KiB max tx size
 * (each input adds ~37 bytes).
 */
const MAX_INPUTS = 200;

/* the device signs with at most this many keys */
const MAX_SIGNERS = 32;

/* widest uint encoding, so fee estimates are an upper bound */
const MAX_UINT64 = '18446744073709551615';

const ZERO = BigInt(0);

const sum = (utxos: { lovelace: string }[]) =>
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

/**
 * The largest UTxOs, in order, as long as they need at most MAX_SIGNERS keys
 * and MAX_INPUTS inputs.
 */
const takeSignable = (utxos: ICardanoSpendableUtxo[]) => {
  const taken: ICardanoSpendableUtxo[] = [];
  const signers = new Set<string>();

  for (const utxo of utxos) {
    if (taken.length >= MAX_INPUTS) break;
    if (!signers.has(utxo.owner.address) && signers.size >= MAX_SIGNERS) {
      continue;
    }
    signers.add(utxo.owner.address);
    taken.push(utxo);
  }

  return taken;
};

interface ISelection {
  inputs: ICardanoSpendableUtxo[];
  fee: bigint;
  change: bigint;
}

/**
 * Largest-first selection. For each candidate input set:
 *  1. try with a change output (change must meet the min UTxO)
 *  2. otherwise try without change, giving the dust to the fee
 * Every distinct input address adds a signature, which the fee covers.
 */
const selectInputs = (params: {
  utxos: ICardanoSpendableUtxo[];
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

  for (let count = 1; count <= utxos.length; count += 1) {
    const inputs = utxos.slice(0, count);
    const total = sum(inputs);
    const signerCount = getSigners(inputs).length;

    const feeWithChange = estimateFee(
      feeParams,
      inputs,
      [recipient, { address: changeAddress, lovelace: MAX_UINT64 }],
      ttl,
      signerCount,
    );
    const change = total - amount - feeWithChange;
    if (change >= minChange) {
      return { inputs, fee: feeWithChange, change };
    }

    const feeWithoutChange = estimateFee(
      feeParams,
      inputs,
      [recipient],
      ttl,
      signerCount,
    );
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
  const { extraData } = account as ICardanoAccount;
  assert(
    extraData?.xpub,
    new Error('Cardano account has no xpub, it has to be added again'),
  );
  const feeParams = txn.staticData.params;
  const output = txn.userInputs.outputs[0];

  const [state, tip] = await Promise.all([
    fetchAccountState({
      accountXpub: extraData.xpub,
      stakePublicKey: extraData.stakePublicKey,
      stakeAddress: extraData.stakeAddress,
      network,
    }),
    getTip(network),
  ]);
  const ownAddresses = new Set(state.addresses.map(a => a.address));

  const isValidAddress =
    !!output.address &&
    validateAddress({ address: output.address, coinId: coin.id });

  const result: IPreparedCardanoTransaction = {
    ...txn,
    validation: {
      outputs: [isValidAddress],
      hasEnoughBalance: true,
      isValidFee: true,
      ownOutputAddressNotAllowed: [ownAddresses.has(output.address)],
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
      signers: [],
    },
  };

  if (!isValidAddress) return result;

  const minOutput = getMinUtxoLovelace(feeParams, output.address);
  result.computedData.minOutputAmount = minOutput.toString();

  const ttl = tip.slot + TTL_SLOTS;
  result.computedData.ttl = ttl;

  const spendable = takeSignable(getSpendableUtxos(state));
  // change goes to `a'/0/0` in single address mode, otherwise to a fresh
  // internal address. The device checks it against the account's keys
  // before hiding it.
  const change = isSingleAddressMode(extraData)
    ? getFirstExternalAddress(state.addresses)
    : getNextChangeAddress(state.addresses);
  const changeAddress = change.address;

  if (txn.userInputs.isSendAll) {
    const inputs = spendable;
    const fee = estimateFee(
      feeParams,
      inputs,
      [{ address: output.address, lovelace: MAX_UINT64 }],
      ttl,
      getSigners(inputs).length,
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
      signers: getSigners(inputs),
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
    signers: getSigners(selection.inputs),
    change: selection.change > ZERO ? change : undefined,
  };

  return result;
};
