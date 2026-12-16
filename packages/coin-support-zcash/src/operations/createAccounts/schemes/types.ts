import { IDerivationScheme } from '@cypherock/coin-support-interfaces';

export const ZcashDerivationSchemeMap = {
  transparent: 'transparent',
} as const;

export type ZcashDerivationSchemeName =
  (typeof ZcashDerivationSchemeMap)[keyof typeof ZcashDerivationSchemeMap];

export interface IZcashDerivationScheme extends IDerivationScheme {
  name: ZcashDerivationSchemeName;
}
