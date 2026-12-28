import { IDerivationScheme } from '@cypherock/coin-support-interfaces';

/** CIP-3 root key schemes, saved as the account's `derivationScheme` */
export const CardanoDerivationSchemeMap = {
  icarus: 'icarus',
  ledger: 'ledger',
} as const;

export type CardanoDerivationSchemeName =
  (typeof CardanoDerivationSchemeMap)[keyof typeof CardanoDerivationSchemeMap];

export interface ICardanoDerivationScheme extends IDerivationScheme {
  name: CardanoDerivationSchemeName;
}
