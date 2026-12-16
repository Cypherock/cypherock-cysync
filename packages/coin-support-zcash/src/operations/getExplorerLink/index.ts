import { IGetExplorerLink } from '@cypherock/coin-support-interfaces';

export const getExplorerLink = (params: IGetExplorerLink) =>
  `https://blockchair.com/zcash/transaction/${params.transaction.hash}`;
