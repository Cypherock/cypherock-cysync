import { CardanoNetwork } from '@cypherock/coins';

import {
  getAccountAddresses,
  getAccountUtxos,
  ICardanoAccountUtxo,
} from '../services';
import {
  CardanoChain,
  discoverAccountAddresses,
  ICardanoAccountAddress,
  ICardanoXpub,
} from '../utils';

const ZERO = BigInt(0);

export interface ICardanoAccountKeys {
  accountXpub: ICardanoXpub;
  stakePublicKey: string;
  stakeAddress: string;
  network: CardanoNetwork;
}

export interface ICardanoAccountState {
  addresses: ICardanoAccountAddress[];
  /** UTxOs on the account's own addresses */
  utxos: ICardanoAccountUtxo[];
}

export const fetchAccountAddresses = async (keys: ICardanoAccountKeys) => {
  const { addresses: usedAddresses } = await getAccountAddresses(
    keys.stakeAddress,
    keys.network,
  );

  return discoverAccountAddresses({ ...keys, usedAddresses });
};

export const fetchAccountState = async (
  keys: ICardanoAccountKeys,
): Promise<ICardanoAccountState> => {
  const [addresses, { utxos }] = await Promise.all([
    fetchAccountAddresses(keys),
    getAccountUtxos(keys.stakeAddress, keys.network),
  ]);

  const own = new Set(addresses.map(a => a.address));
  return { addresses, utxos: utxos.filter(u => own.has(u.address)) };
};

export const sumLovelace = (utxos: { lovelace: string }[]) =>
  utxos.reduce((acc, u) => acc + BigInt(u.lovelace), ZERO);

/**
 * ADA-only UTxOs grouped by external address, largest first.
 *
 * The device signs with a single key, so a transaction can only spend from
 * one address, and the device only accepts external payment paths.
 */
export const getSpendableByAddress = (state: ICardanoAccountState) => {
  const byAddress = new Map<string, ICardanoAccountUtxo[]>();
  for (const utxo of state.utxos) {
    if (utxo.assets.length === 0) {
      byAddress.set(utxo.address, [
        ...(byAddress.get(utxo.address) ?? []),
        utxo,
      ]);
    }
  }

  return state.addresses
    .filter(a => a.chain === CardanoChain.external && byAddress.has(a.address))
    .map(a => {
      const utxos = byAddress.get(a.address) ?? [];
      return { address: a, utxos, total: sumLovelace(utxos) };
    })
    .sort((a, b) => {
      if (a.total === b.total) return 0;
      return a.total > b.total ? -1 : 1;
    });
};

/** the most one transaction can spend: the largest single-address amount */
export const getSpendableBalance = (state: ICardanoAccountState) =>
  getSpendableByAddress(state)[0]?.total ?? ZERO;
