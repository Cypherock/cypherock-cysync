import { IGetExplorerLink } from '@cypherock/coin-support-interfaces';
import { cardanoCoinList } from '@cypherock/coins';

const getExplorerBaseUrl = (assetId: string) =>
  cardanoCoinList[assetId]?.network === 'mainnet'
    ? 'https://cardanoscan.io'
    : 'https://preprod.cardanoscan.io';

export const getExplorerLink = (params: IGetExplorerLink) => {
  const { transaction } = params;
  const baseUrl = getExplorerBaseUrl(transaction.parentAssetId);

  return `${baseUrl}/transaction/${transaction.hash}`;
};
