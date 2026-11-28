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
 */
export const derivationPathSchemes: Record<
  CardanoDerivationSchemeName,
  ICardanoDerivationScheme
> = {
  [CardanoDerivationSchemeMap.default]: {
    name: CardanoDerivationSchemeMap.default,
    generator: createDerivationPathGenerator("m/1852'/1815'/0'/0/i"),
    threshold: 2,
    newAccountLimit: 1,
  },
};
