import { createDerivationPathGenerator } from '@cypherock/coin-support-utils';

import {
  CardanoDerivationSchemeMap,
  CardanoDerivationSchemeName,
  ICardanoDerivationScheme,
} from './types';

/**
 * Account `i` is the CIP-1852 account `m/1852'/1815'/i'`. Its addresses are
 * derived from the account xpub, with the stake key `m/1852'/1815'/i'/2/0`.
 *
 * Both schemes use the same paths but different root keys (CIP-3): Icarus is
 * what Yoroi, Eternl, Lace and Daedalus use, Ledger what Ledger devices use.
 * The device is asked once per scheme, in this order.
 *
 * Paths: https://cips.cardano.org/cip/CIP-1852
 * Icarus: https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/Icarus.md
 * Ledger: https://github.com/cardano-foundation/CIPs/blob/master/CIP-0003/Ledger_BitBox02.md
 */
export const derivationPathSchemes: Record<
  CardanoDerivationSchemeName,
  ICardanoDerivationScheme
> = {
  [CardanoDerivationSchemeMap.icarus]: {
    name: CardanoDerivationSchemeMap.icarus,
    generator: createDerivationPathGenerator("m/1852'/1815'/i'"),
    threshold: 2,
    newAccountLimit: 1,
  },
  [CardanoDerivationSchemeMap.ledger]: {
    name: CardanoDerivationSchemeMap.ledger,
    generator: createDerivationPathGenerator("m/1852'/1815'/i'"),
    threshold: 2,
    newAccountLimit: 1,
  },
};
