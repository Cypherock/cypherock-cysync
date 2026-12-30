import { createDerivationPathGenerator } from '@cypherock/coin-support-utils';

import {
  ZcashDerivationSchemeMap,
  ZcashDerivationSchemeName,
  IZcashDerivationScheme,
} from './types';

// BIP-44 with SLIP-44 coin type 133. Fixed: the X1 app accepts only this path.
export const derivationPathSchemes: Record<
  ZcashDerivationSchemeName,
  IZcashDerivationScheme
> = {
  [ZcashDerivationSchemeMap.transparent]: {
    name: ZcashDerivationSchemeMap.transparent,
    generator: createDerivationPathGenerator("m/44'/133'/i'"),
    threshold: 2,
    newAccountLimit: 1,
  },
};
