import { createDerivationPathGenerator } from '@cypherock/coin-support-utils';

import {
  CardanoDerivationSchemeMap,
  CardanoDerivationSchemeName,
  ICardanoDerivationScheme,
} from './types';

/**
 * One address per account: account `i` is the CIP-1852 external payment key
 * `m/1852'/1815'/0'/0/i`. The X1 firmware only allows account `0'`, so every
 * account shares the stake key `m/1852'/1815'/0'/2/0`.
 *
 * Both schemes use the same paths but different root keys (CIP-3): Icarus is
 * what Yoroi, Eternl, Lace and Daedalus use, Ledger what Ledger devices use.
 * The device is asked once per scheme, in this order.
 */
export const derivationPathSchemes: Record<
  CardanoDerivationSchemeName,
  ICardanoDerivationScheme
> = {
  [CardanoDerivationSchemeMap.icarus]: {
    name: CardanoDerivationSchemeMap.icarus,
    generator: createDerivationPathGenerator("m/1852'/1815'/0'/0/i"),
    threshold: 2,
    newAccountLimit: 1,
  },
  [CardanoDerivationSchemeMap.ledger]: {
    name: CardanoDerivationSchemeMap.ledger,
    generator: createDerivationPathGenerator("m/1852'/1815'/0'/0/i"),
    threshold: 2,
    newAccountLimit: 1,
  },
};
