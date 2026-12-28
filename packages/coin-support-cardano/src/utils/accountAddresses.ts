import { CardanoNetwork } from '@cypherock/coins';

import { deriveBaseAddress } from './address';
import { CardanoChain, deriveChildXpub, ICardanoXpub } from './bip32';

/**
 * unused addresses in a row after which a chain is not searched further, the
 * BIP-44 gap limit that CIP-1852 wallets follow:
 * https://github.com/bitcoin/bips/blob/master/bip-0044.mediawiki#address-gap-limit
 */
export const ADDRESS_GAP_LIMIT = 20;

export interface ICardanoAccountAddress {
  address: string;
  chain: number;
  index: number;
  /** payment public key, hex */
  publicKey: string;
  isUsed: boolean;
}

/**
 * Derives the base addresses of an account on the external and internal
 * chains, until `gapLimit` addresses in a row are unused.
 *
 * `usedAddresses` comes from the chain, by stake address. Only the addresses
 * derived here belong to the account: an address with the account's stake
 * key but another payment key is someone else's.
 */
export const discoverAccountAddresses = (params: {
  accountXpub: ICardanoXpub;
  stakePublicKey: string;
  network: CardanoNetwork;
  usedAddresses: Iterable<string>;
  gapLimit?: number;
}): ICardanoAccountAddress[] => {
  const {
    accountXpub,
    stakePublicKey,
    network,
    gapLimit = ADDRESS_GAP_LIMIT,
  } = params;
  const used = new Set(params.usedAddresses);
  const addresses: ICardanoAccountAddress[] = [];

  for (const chain of [CardanoChain.external, CardanoChain.internal]) {
    const chainXpub = deriveChildXpub(accountXpub, chain);

    for (let index = 0, unusedInARow = 0; unusedInARow < gapLimit; index += 1) {
      const { publicKey } = deriveChildXpub(chainXpub, index);
      const address = deriveBaseAddress(publicKey, stakePublicKey, network);
      const isUsed = used.has(address);

      addresses.push({ address, chain, index, publicKey, isUsed });
      unusedInARow = isUsed ? 0 : unusedInARow + 1;
    }
  }

  return addresses;
};

const getNextUnused = (addresses: ICardanoAccountAddress[], chain: number) => {
  const next = addresses.find(a => a.chain === chain && !a.isUsed);
  if (!next) {
    throw new Error(`No unused cardano address was derived on chain ${chain}`);
  }
  return next;
};

/** `a'/0/0`, the only address used in single address mode */
export const getFirstExternalAddress = (
  addresses: ICardanoAccountAddress[],
) => {
  const first = addresses.find(
    a => a.chain === CardanoChain.external && a.index === 0,
  );
  if (!first) {
    throw new Error('The first cardano receive address was not derived');
  }
  return first;
};

/** first unused address on the external chain, used to receive */
export const getNextReceiveAddress = (addresses: ICardanoAccountAddress[]) =>
  getNextUnused(addresses, CardanoChain.external);

/** first unused address on the internal chain, used for change */
export const getNextChangeAddress = (addresses: ICardanoAccountAddress[]) =>
  getNextUnused(addresses, CardanoChain.internal);

const sumFor = (
  ios: { address: string; lovelace: string }[],
  own: Set<string>,
  isOwn: boolean,
) =>
  ios
    .filter(io => own.has(io.address) === isOwn)
    .reduce((acc, io) => acc + BigInt(io.lovelace), BigInt(0));

/**
 * A transaction spending any of the account's UTxOs is a send of what went
 * to other addresses (zero for a transfer between own addresses), otherwise
 * it is a receive of what reached the account. Fees are not included.
 */
export const classifyAccountTransaction = (
  tx: {
    inputs: { address: string; lovelace: string }[];
    outputs: { address: string; lovelace: string }[];
  },
  own: Set<string>,
): { isSend: boolean; amount: bigint } => {
  const isSend = sumFor(tx.inputs, own, true) > BigInt(0);
  return {
    isSend,
    amount: sumFor(tx.outputs, own, !isSend),
  };
};
