import './__helpers__/setup';
import { formatDisplayPrice } from '@cypherock/coin-support-utils';
import { BtcIdMap, coinFamiliesMap, EvmIdMap } from '@cypherock/coins';
import {
  AccountTypeMap,
  IAccount,
  IPriceInfo,
  ITransaction,
  IWallet,
  TransactionStatusMap,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';
import { describe, expect, jest, test, beforeEach } from '@jest/globals';
import { createSelector } from '@reduxjs/toolkit';
import { act, renderHook } from '@testing-library/react';
import lodash from 'lodash';
import React from 'react';

import { mapTransactionForDisplay } from '../src/hooks/useDisplayTransactions';
import { useSubAccounts } from '../src/hooks/useSubAccounts';
import { useWalletPage } from '../src/pages/MainApp/hooks/useWalletPage';

let mockState = {
  currency: 'usd',
  isDiscreetMode: false,
  wallets: [] as IWallet[],
  accounts: [] as IAccount[],
  priceInfos: [] as IPriceInfo[],
  accountSyncMap: {} as Record<string, { syncState?: string }>,
  queryWalletId: 'wallet-1',
};

const updateMockState = (patch: Partial<typeof mockState>) => {
  mockState = { ...mockState, ...patch };
};

const mockDispatch = jest.fn();
const mockNavigateTo = jest.fn();

const mockSelectLanguage = (s: typeof mockState) => ({
  lang: 'en',
  strings: {
    history: {
      transactionType: {
        send: 'Sent',
        receive: 'Received',
      },
    },
    wallet: {},
  },
  _state: s,
});
const mockSelectWallets = (s: typeof mockState) => ({ wallets: s.wallets });
const mockSelectCurrentCurrencyPriceInfos = createSelector(
  [
    (s: typeof mockState) => s.priceInfos,
    (_s: typeof mockState, currency: string) => currency,
  ],
  (priceInfos, currency) =>
    priceInfos.filter(p => p.currency.toLowerCase() === currency.toLowerCase()),
);
const mockSelectAccountSync = (s: typeof mockState) => ({
  accountSyncMap: s.accountSyncMap,
});
const mockSelectDiscreetMode = (s: typeof mockState) => ({
  active: s.isDiscreetMode,
});
const mockSelectLastConnectedFirmware = () => ({ isFirmwareBtcOnly: false });

jest.mock('@cypherock/coin-support', () => ({
  getCoinSupport: () => ({
    getExplorerLink: () => 'https://example.com/tx',
  }),
}));

jest.mock('~/actions', () => ({
  openHistoryDialog: jest.fn(),
  openAddAccountDialog: jest.fn(),
  openAddTokenDialog: jest.fn(),
  syncAccounts: jest.fn(),
}));

jest.mock('~/components', () => ({
  CoinIcon: () => React.createElement('span'),
  PrivateSendShieldIcon: () => React.createElement('span'),
  getPrivateSendBadge: () => undefined,
  isPrivateSendTransaction: () => false,
}));

jest.mock('~/constants', () => ({
  routes: {
    portfolio: { path: '/portfolio' },
    wallet: { path: '/wallet' },
    account: { path: '/account' },
  },
}));

jest.mock('~/context', () => ({
  useCurrency: () => ({ currentCurrency: mockState.currency }),
}));

jest.mock('~/hooks', () => ({
  useAccounts: () => mockState.accounts,
  useTransactions: () => [],
  useNavigateTo: () => mockNavigateTo,
  useQuery: () => new URLSearchParams(`id=${mockState.queryWalletId}`),
  useStateToRef: (val: unknown) => ({ current: val }),
  useWindowSize: () => ({ windowWidth: 1440, windowHeight: 900 }),
}));

jest.mock('../src/hooks/useAccounts', () => ({
  useAccounts: () => mockState.accounts,
}));

jest.mock('~/store', () => ({
  selectLanguage: (s: typeof mockState) => mockSelectLanguage(s),
  selectWallets: (s: typeof mockState) => mockSelectWallets(s),
  selectCurrentCurrencyPriceInfos: (s: typeof mockState, currency: string) =>
    mockSelectCurrentCurrencyPriceInfos(s, currency),
  selectAccountSync: (s: typeof mockState) => mockSelectAccountSync(s),
  selectDiscreetMode: (s: typeof mockState) => mockSelectDiscreetMode(s),
  selectLastConnectedFirmware: () => mockSelectLastConnectedFirmware(),
  AccountSyncStateMap: {
    syncing: 'syncing',
    synced: 'synced',
    failed: 'failed',
  },
  useAppDispatch: () => mockDispatch,
  useAppSelector: (fn: (s: typeof mockState) => unknown) => fn(mockState),
}));

jest.mock('~/utils', () => ({
  getDisplayTransactionType: (txn: ITransaction) =>
    txn.type === TransactionTypeMap.send ? 'Sent' : 'Received',
  transactionIconMap: {
    send: () => React.createElement('span'),
    receive: () => React.createElement('span'),
  },
}));

jest.mock('../src', () => ({
  CoinIcon: () => React.createElement('span'),
  selectDiscreetMode: (s: typeof mockState) => mockSelectDiscreetMode(s),
  selectCurrentCurrencyPriceInfos: (s: typeof mockState, currency: string) =>
    mockSelectCurrentCurrencyPriceInfos(s, currency),
  useAppSelector: (fn: (s: typeof mockState) => unknown) => fn(mockState),
  useCurrency: () => ({ currentCurrency: mockState.currency }),
}));

const USDT_ID = 'ethereum:tether';
const BNB_ID = 'ethereum:binancecoin';

const baseWallet: IWallet = {
  __id: 'wallet-1',
  name: 'Main Wallet',
  deviceId: 'device-1',
  hasPassphrase: false,
  hasPin: false,
};

const makeBtcAccount = (overrides: Partial<IAccount> = {}): IAccount => ({
  __id: 'acc-btc',
  name: 'Bitcoin 1',
  xpubOrAddress: 'xpub-btc',
  balance: '5000000', // 0.05 BTC
  unit: 'BTC',
  derivationPath: "m/84'/0'/0'",
  derivationScheme: 'segwit',
  type: AccountTypeMap.account,
  familyId: coinFamiliesMap.bitcoin,
  assetId: BtcIdMap.bitcoin,
  parentAssetId: BtcIdMap.bitcoin,
  walletId: 'wallet-1',
  ...overrides,
});

const makeEthAccount = (overrides: Partial<IAccount> = {}): IAccount => ({
  __id: 'acc-eth',
  name: 'Ethereum 1',
  xpubOrAddress: '0xabc',
  balance: '10000000000000000000', // 10 ETH
  unit: 'ETH',
  derivationPath: "m/44'/60'/0'/0/0",
  type: AccountTypeMap.account,
  familyId: coinFamiliesMap.evm,
  assetId: EvmIdMap.ethereum,
  parentAssetId: EvmIdMap.ethereum,
  walletId: 'wallet-1',
  ...overrides,
});

const makeTxn = (
  id: string,
  satoshis: string,
  overrides: Partial<ITransaction> = {},
): ITransaction => ({
  __id: id,
  hash: `0xhash-${id}`,
  fees: '1000',
  amount: satoshis,
  status: TransactionStatusMap.success,
  type: TransactionTypeMap.receive,
  timestamp: 1700000000000,
  blockHeight: 1,
  inputs: [],
  outputs: [],
  confirmations: 6,
  accountId: 'acc-btc',
  walletId: 'wallet-1',
  assetId: BtcIdMap.bitcoin,
  parentAssetId: BtcIdMap.bitcoin,
  familyId: coinFamiliesMap.bitcoin,
  ...overrides,
});

beforeEach(() => {
  mockState = {
    currency: 'usd',
    isDiscreetMode: false,
    wallets: [baseWallet],
    accounts: [makeBtcAccount()],
    priceInfos: [],
    accountSyncMap: {},
    queryWalletId: 'wallet-1',
  };
  mockDispatch.mockClear();
  mockNavigateTo.mockClear();
});

describe('Transaction value sorting and CSV export formatting', () => {
  const lang = mockSelectLanguage(mockState) as any;

  test('produces finite numeric value for sorting and plain numeric displayValueWithoutUnit across currencies', () => {
    const accounts = [makeBtcAccount()];
    const priceInfos: IPriceInfo[] = [
      {
        assetId: BtcIdMap.bitcoin,
        currency: 'usd',
        latestPrice: '60000',
        lastSyncedAt: 1700000000000,
      },
      {
        assetId: BtcIdMap.bitcoin,
        currency: 'eur',
        latestPrice: '50000',
        lastSyncedAt: 1700000000000,
      },
    ];

    const smallRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-small', '500000'), // 0.005 BTC -> $300.00
      priceInfos,
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'usd',
    });

    const largeRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-large', '50000000'), // 0.5 BTC -> $30,000.00
      priceInfos,
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'usd',
    });

    const eurRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-eur', '50000000'), // 0.5 BTC -> €25,000.00
      priceInfos,
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'eur',
    });

    expect(Number.isNaN(smallRow.value)).toBe(false);
    expect(Number.isNaN(largeRow.value)).toBe(false);
    expect(smallRow.value).toBe(300);
    expect(largeRow.value).toBe(30000);
    expect(eurRow.value).toBe(25000);

    // Sorting descending by value must order $30,000 before $300
    const sortedDesc = lodash.orderBy(
      [smallRow, largeRow],
      ['value'],
      ['desc'],
    );
    expect(sortedDesc.map(r => r.id)).toEqual(['tx-large', 'tx-small']);

    // CSV countervalueAmount must be unitless/numeric (no currency symbol or grouping commas)
    expect(smallRow.displayValueWithoutUnit).toBe('300.00');
    expect(largeRow.displayValueWithoutUnit).toBe('30000.00');
    expect(eurRow.displayValueWithoutUnit).toBe('25000.00');
    expect(largeRow.displayValue).toBe(formatDisplayPrice(30000, 'usd'));
  });

  test('preserves currency-specific decimal precision in displayValueWithoutUnit for JPY (0) and KWD (3)', () => {
    const accounts = [makeBtcAccount()];
    const priceInfos: IPriceInfo[] = [
      {
        assetId: BtcIdMap.bitcoin,
        currency: 'jpy',
        latestPrice: '123',
        lastSyncedAt: 1700000000000,
      },
      {
        assetId: BtcIdMap.bitcoin,
        currency: 'kwd',
        latestPrice: '123.456',
        lastSyncedAt: 1700000000000,
      },
    ];

    const jpyRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-jpy', '100000000'), // 1 BTC -> 123 JPY (0 decimals)
      priceInfos,
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'jpy',
    });

    const kwdRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-kwd', '100000000'), // 1 BTC -> 123.456 KWD (3 decimals)
      priceInfos,
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'kwd',
    });

    const unpricedJpyRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-jpy-zero', '100000000'),
      priceInfos: [],
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'jpy',
    });

    const unpricedKwdRow = mapTransactionForDisplay({
      transaction: makeTxn('tx-kwd-zero', '100000000'),
      priceInfos: [],
      wallets: [baseWallet],
      accounts,
      lang,
      isDiscreetMode: false,
      currency: 'kwd',
    });

    expect(jpyRow.value).toBe(123);
    expect(jpyRow.displayValueWithoutUnit).toBe('123');
    expect(unpricedJpyRow.displayValueWithoutUnit).toBe('0');

    expect(kwdRow.value).toBe(123.456);
    expect(kwdRow.displayValueWithoutUnit).toBe('123.456');
    expect(unpricedKwdRow.displayValueWithoutUnit).toBe('0.000');
  });
});

describe('useWalletPage value sorting and currency handling', () => {
  test('sorts priced accounts and token accounts numerically by value', () => {
    const usdtSubAccount: IAccount = {
      __id: 'sub-usdt',
      name: 'Tether',
      xpubOrAddress: '0xabc',
      balance: '5000000000', // 5,000 USDT (6 decimals)
      unit: 'USDT',
      derivationPath: "m/44'/60'/0'/0/0",
      type: AccountTypeMap.subAccount,
      familyId: coinFamiliesMap.evm,
      assetId: USDT_ID,
      parentAssetId: EvmIdMap.ethereum,
      parentAccountId: 'acc-eth',
      walletId: 'wallet-1',
    };

    const unpricedBtc = makeBtcAccount({
      __id: 'acc-unpriced',
      name: 'Bitcoin Unpriced',
      balance: '0',
    });

    updateMockState({
      accounts: [
        makeBtcAccount(), // 0.05 BTC * $60,000 = $3,000
        makeEthAccount(), // 10 ETH * $2,500 = $25,000
        unpricedBtc, // $0
        usdtSubAccount, // 5,000 USDT * $1 = $5,000
      ],
      priceInfos: [
        {
          assetId: BtcIdMap.bitcoin,
          currency: 'usd',
          latestPrice: '60000',
          lastSyncedAt: 1700000000000,
        },
        {
          assetId: EvmIdMap.ethereum,
          currency: 'usd',
          latestPrice: '2500',
          lastSyncedAt: 1700000000000,
        },
        {
          assetId: USDT_ID,
          currency: 'usd',
          latestPrice: '1',
          lastSyncedAt: 1700000000000,
        },
      ],
    });

    const { result } = renderHook(() => useWalletPage());

    const btcRow = result.current.accountList.find(a => a.id === 'acc-btc');
    const ethRow = result.current.accountList.find(a => a.id === 'acc-eth');
    expect(btcRow?.value).toBe(3000);
    expect(ethRow?.value).toBe(25000);
    expect(ethRow?.tokens?.[0].value).toBe(5000);

    act(() => {
      result.current.onSort('value');
    });
    expect(result.current.displayedData.map(a => a.id)).toEqual([
      'acc-unpriced',
      'acc-btc',
      'acc-eth',
    ]);

    act(() => {
      result.current.onSort('value');
    });
    expect(result.current.displayedData.map(a => a.id)).toEqual([
      'acc-eth',
      'acc-btc',
      'acc-unpriced',
    ]);
  });

  test('formats fallback zero value using active currency and reacts when currency changes', () => {
    updateMockState({
      currency: 'usd',
      accounts: [makeBtcAccount()],
      priceInfos: [],
    });

    const { result, rerender } = renderHook(() => useWalletPage());
    expect(result.current.accountList[0].displayValue).toBe(
      formatDisplayPrice('0.00', 'usd'),
    );

    updateMockState({ currency: 'eur' });
    rerender();
    expect(result.current.accountList[0].displayValue).toBe(
      formatDisplayPrice('0.00', 'eur'),
    );
  });
});

describe('useSubAccounts decimal sorting and discreet mode reactivity', () => {
  const usdtAccount: IAccount = {
    __id: 'sub-usdt',
    name: 'Tether',
    xpubOrAddress: '0xabc',
    balance: '100000000', // 100 USDT (6 decimals)
    unit: 'USDT',
    derivationPath: "m/44'/60'/0'/0/0",
    type: AccountTypeMap.subAccount,
    familyId: coinFamiliesMap.evm,
    assetId: USDT_ID,
    parentAssetId: EvmIdMap.ethereum,
    parentAccountId: 'acc-eth',
    walletId: 'wallet-1',
  };

  const bnbAccount: IAccount = {
    __id: 'sub-bnb',
    name: 'BNB',
    xpubOrAddress: '0xabc',
    balance: '500000000000000000', // 0.5 BNB (18 decimals)
    unit: 'BNB',
    derivationPath: "m/44'/60'/0'/0/0",
    type: AccountTypeMap.subAccount,
    familyId: coinFamiliesMap.evm,
    assetId: BNB_ID,
    parentAssetId: EvmIdMap.ethereum,
    parentAccountId: 'acc-eth',
    walletId: 'wallet-1',
  };

  test('uses decimal-adjusted amount for balance sorting', () => {
    updateMockState({
      accounts: [makeEthAccount(), usdtAccount, bnbAccount],
      priceInfos: [
        {
          assetId: USDT_ID,
          currency: 'usd',
          latestPrice: '1',
          lastSyncedAt: 1700000000000,
        },
        {
          assetId: BNB_ID,
          currency: 'usd',
          latestPrice: '600',
          lastSyncedAt: 1700000000000,
        },
      ],
    });

    const { result } = renderHook(() =>
      useSubAccounts({ accountId: 'acc-eth' }),
    );

    const usdtRow = result.current.subAccounts.find(s => s.id === 'sub-usdt');
    const bnbRow = result.current.subAccounts.find(s => s.id === 'sub-bnb');

    // 100 USDT must sort greater than 0.5 BNB (not raw base units 1e8 < 5e17)
    expect(usdtRow?.amount).toBe(100);
    expect(bnbRow?.amount).toBe(0.5);
    expect(usdtRow!.amount).toBeGreaterThan(bnbRow!.amount);
    expect(usdtRow?.displayValue).toBe(formatDisplayPrice(100, 'usd'));
  });

  test('masks and unmasks token balances and values when discreet mode toggles', () => {
    updateMockState({
      accounts: [makeEthAccount(), usdtAccount],
      priceInfos: [
        {
          assetId: USDT_ID,
          currency: 'usd',
          latestPrice: '1',
          lastSyncedAt: 1700000000000,
        },
      ],
      isDiscreetMode: false,
    });

    const { result, rerender } = renderHook(() =>
      useSubAccounts({ accountId: 'acc-eth' }),
    );

    expect(result.current.subAccounts[0].displayAmount).toBe('100 USDT');
    expect(result.current.subAccounts[0].displayValue).toBe(
      formatDisplayPrice(100, 'usd'),
    );

    // Toggling discreet mode must immediately mask token balances and values
    updateMockState({ isDiscreetMode: true });
    rerender();

    expect(result.current.subAccounts[0].displayAmount).toBe('**** USDT');
    expect(result.current.subAccounts[0].displayValue).toBe('****');
    expect(result.current.subAccounts[0].amountTooltip).toBeUndefined();

    // Toggling discreet mode back off must restore visible values
    updateMockState({ isDiscreetMode: false });
    rerender();

    expect(result.current.subAccounts[0].displayAmount).toBe('100 USDT');
    expect(result.current.subAccounts[0].displayValue).toBe(
      formatDisplayPrice(100, 'usd'),
    );
  });
});
