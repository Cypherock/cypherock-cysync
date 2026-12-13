import { DerivationScheme } from '@cypherock/sdk-app-cardano';

import { CardanoDerivationSchemeMap } from '../operations/createAccounts/schemes/types';

/** Accounts made before the scheme was saved are Ledger accounts */
export const getDeviceDerivationScheme = (derivationScheme?: string) =>
  derivationScheme === CardanoDerivationSchemeMap.icarus
    ? DerivationScheme.DERIVATION_SCHEME_ICARUS
    : DerivationScheme.DERIVATION_SCHEME_LEDGER;
