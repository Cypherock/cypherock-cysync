import { CardanoNetwork } from '@cypherock/coins';

import {
  getAccountAddresses,
  getAccountUtxos,
  ICardanoAccountUtxo,
} from '../services';
import {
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

export interface ICardanoSpendableUtxo extends ICardanoAccountUtxo {
  /** the account address holding the UTxO, with its derivation */
  owner: ICardanoAccountAddress;
}

/**
 * ADA-only UTxOs of the account, largest first, with the address that has to
 * sign for each. UTxOs carrying native tokens can't be spent by the device.
 */
export const getSpendableUtxos = (
  state: ICardanoAccountState,
): ICardanoSpendableUtxo[] => {
  const owners = new Map(state.addresses.map(a => [a.address, a]));

  return state.utxos
    .flatMap(u => {
      const owner = owners.get(u.address);
      return owner && u.assets.length === 0 ? [{ ...u, owner }] : [];
    })
    .sort((a, b) => {
      const diff = BigInt(b.lovelace) - BigInt(a.lovelace);
      if (diff === ZERO) return 0;
      return diff > ZERO ? 1 : -1;
    });
};

export const getSpendableBalance = (state: ICardanoAccountState) =>
  sumLovelace(getSpendableUtxos(state));

/** the distinct addresses that have to sign for `utxos`, in input order */
export const getSigners = (utxos: ICardanoSpendableUtxo[]) => {
  const signers = new Map<string, ICardanoAccountAddress>();
  for (const utxo of utxos) {
    signers.set(utxo.owner.address, utxo.owner);
  }
  return Array.from(signers.values());
};

/** single address mode is on unless it was turned off */
export const isSingleAddressMode = (extraData?: {
  isSingleAddress?: boolean;
}) => extraData?.isSingleAddress !== false;
