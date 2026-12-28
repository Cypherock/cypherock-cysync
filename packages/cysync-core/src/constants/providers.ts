import {
  changellyIcon,
  changenowIcon,
  simpleswapIcon,
} from '@cypherock/cysync-ui';

export const providerImageUrlMap: Record<string, string> = {
  changenow: 'https://changenow.io/favicon.ico',
  moonpay: 'https://www.moonpay.com/favicon-purple-32x32.png',
  banxa:
    'https://banxa.com/wp-content/uploads/2025/02/cropped-Banxa-Icon-RGB-Favicon-32x32.png',
  wert: 'https://wert.io/favicon.ico',
  kado: 'https://app.kado.money/favicon/favicon-32x32.png',
  transak: 'https://transak.com/favicon.png',
  binance: 'https://bin.bnbstatic.com/static/images/common/favicon.ico',
};

const swapProviderFallbackImageMap: Record<string, string> = {
  changenow: changenowIcon,
  changelly: changellyIcon,
  simpleswap: simpleswapIcon,
};

export const getSwapProviderFallbackImage = (
  providerName?: string,
): string | undefined =>
  swapProviderFallbackImageMap[
    (providerName ?? '').toLowerCase().replace(/[^a-z]/g, '')
  ];
