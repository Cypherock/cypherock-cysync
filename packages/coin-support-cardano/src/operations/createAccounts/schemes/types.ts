import { IDerivationScheme } from '@cypherock/coin-support-interfaces';

export const CardanoDerivationSchemeMap = {
  default: '',
} as const;

export type CardanoDerivationSchemeName =
  (typeof CardanoDerivationSchemeMap)[keyof typeof CardanoDerivationSchemeMap];

export interface ICardanoDerivationScheme extends IDerivationScheme {
  name: CardanoDerivationSchemeName;
}
