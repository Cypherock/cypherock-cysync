import { AuthTokenConfig } from '../utils';

// Development only: lets a dev build talk to a local inheritance server with
// seeded test wallets instead of an X1 device. It needs the COVER_DEV_SESSION
// flag and a non-production run, so it can never be active in a packaged app.
// The seeded wallets are read from localStorage, e.g.
// localStorage.setItem('coverDevSession', JSON.stringify({ wallets: [...] }))

export const DEV_SESSION_KEY = 'coverDevSession';

export interface IInheritanceDevSessionWallet {
  walletId: string;
  walletName: string;
  role?: string;
  planType?: string;
  accessToken: string;
  refreshToken: string;
}

export const isInheritanceDevSessionEnabled = () =>
  Boolean(window.cysyncFeatureFlags?.COVER_DEV_SESSION) &&
  window.cysyncEnv?.IS_PRODUCTION === 'false';

const readSession = (): any => {
  try {
    return JSON.parse(window.localStorage.getItem(DEV_SESSION_KEY) ?? '{}');
  } catch (error) {
    return {};
  }
};

export const getInheritanceDevSessionWallets =
  (): IInheritanceDevSessionWallet[] => {
    if (!isInheritanceDevSessionEnabled()) return [];

    const session = readSession();
    const wallets = Array.isArray(session) ? session : session.wallets;
    if (!Array.isArray(wallets)) return [];

    return wallets.filter(
      wallet => wallet?.walletId && wallet.accessToken && wallet.refreshToken,
    );
  };

export const getInheritanceDevSessionWallet = (walletId?: string) =>
  getInheritanceDevSessionWallets().find(
    wallet => wallet.walletId.toLowerCase() === walletId?.toLowerCase(),
  );

export const isInheritanceDevSessionOwner = (
  wallet: IInheritanceDevSessionWallet,
) => (wallet.role ?? 'owner').toLowerCase() === 'owner';

const storeAccessToken = (walletId: string, accessToken: string) => {
  const session = readSession();
  const wallets = Array.isArray(session) ? session : session.wallets;
  if (!Array.isArray(wallets)) return;

  const wallet = wallets.find(w => w?.walletId === walletId);
  if (!wallet) return;

  wallet.accessToken = accessToken;
  window.localStorage.setItem(DEV_SESSION_KEY, JSON.stringify(session));
};

export const createInheritanceDevSessionAuthTokenConfig = (
  wallet: IInheritanceDevSessionWallet,
  onTokenRefreshed?: (accessToken: string) => void,
): AuthTokenConfig => ({
  accessToken: wallet.accessToken,
  refreshTokenConfig: {
    refreshToken: wallet.refreshToken,
    updateAuthToken: accessToken => {
      storeAccessToken(wallet.walletId, accessToken);
      onTokenRefreshed?.(accessToken);
    },
  },
});
