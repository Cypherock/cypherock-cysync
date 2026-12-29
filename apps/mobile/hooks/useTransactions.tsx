import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  selectAccountSync,
  selectPriceInfos,
  useAppSelector,
  selectCurrency,
} from '@/store';
import { selectWallets, selectUnHiddenAccounts } from '@/store';
import { ILangState, selectLanguage } from '@/store/lang';
import {
  ITransaction,
  IPriceInfo,
  IWallet,
  IAccount,
  TransactionStatus,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';
import lodash from 'lodash';
const {
  convertToUnit,
  formatDisplayAmount,
  formatDisplayPrice,
  getAsset,
  getDefaultUnit,
  getParsedAmount,
  getZeroUnit,
} = require('@cypherock/coin-support-utils');
import { getDisplayTransactionType } from '@/utils/transactions';
const { getCoinSupport } = require('@cypherock/coin-support');
import { BigNumber } from '@cypherock/cysync-utils';
import { format as formatDate } from 'date-fns';
import { CoinIcon } from '@/components/core';
import { selectTransactions } from '@/store/transaction';
import { LanguageStrings } from '@/constants';

type TransactionType = keyof typeof TransactionTypeMap;

export type TransactionTableHeaderKeys =
  keyof LanguageStrings['history']['history']['table'];

export interface TransactionRowData {
  id: string;
  xpubOrAddress: string;
  hash: string;
  assetName: string;
  accountName: string;
  accountTag: string;
  walletName: string;
  walletAndAccount: string;
  displayAmount: string;
  amountTooltip?: string;
  displayValue: string;
  displayFee: string;
  displayFeeValue: string;
  displayFeeWithoutUnit: string;
  displayFeeUnit: string;
  displayAmountWithoutUnit: string;
  displayAmountUnit: string;
  displayValueWithoutUnit: string;
  displayValueUnit: string;
  type: TransactionType;
  typeText: string;
  status: TransactionStatus;
  statusText: string;
  assetIcon: React.FC<{ size?: number }>;
  accountIcon: React.FC<{ size?: number }>;
  time: string;
  timestamp: number;
  dateTime: string;
  date: string;
  dateHeader: string;
  amount: number;
  value: number;
  explorerLink: string;
  txn: ITransaction;
  isGroupHeader: boolean;
  groupText?: string;
  groupIcon?: React.FC<{ width: string; height: string }>;
  remarks: string[];
  network: string;
  destinationTag?: number;
}

export const transactionComparatorMap: Record<
  TransactionTableHeaderKeys,
  string
> = {
  time: 'timestamp',
  amount: 'amount',
};

/** Rows mapped per page of the history list. */
const PAGE_SIZE = 50;

export interface TransactionLookups {
  priceInfoByAsset: Map<string, IPriceInfo>;
  walletById: Map<string, IWallet>;
  accountById: Map<string, IAccount>;
}

/**
 * Indexes built once per pass, so mapping a row does not scan the price,
 * wallet and account lists again for every transaction.
 */
export const buildTransactionLookups = (params: {
  priceInfos: IPriceInfo[];
  wallets: IWallet[];
  accounts: IAccount[];
  currency: string;
}): TransactionLookups => {
  const currency = params.currency.toLowerCase();

  const priceInfoByAsset = new Map<string, IPriceInfo>();
  for (const p of params.priceInfos) {
    if (p.currency.toLowerCase() !== currency) continue;
    if (!priceInfoByAsset.has(p.assetId)) priceInfoByAsset.set(p.assetId, p);
  }

  const walletById = new Map<string, IWallet>();
  for (const w of params.wallets) {
    if (w.__id && !walletById.has(w.__id)) walletById.set(w.__id, w);
  }

  const accountById = new Map<string, IAccount>();
  for (const a of params.accounts) {
    if (a.__id && !accountById.has(a.__id)) accountById.set(a.__id, a);
  }

  return { priceInfoByAsset, walletById, accountById };
};

export const mapTransactionForDisplay = (params: {
  transaction: ITransaction;
  priceInfos: IPriceInfo[];
  wallets: IWallet[];
  accounts: IAccount[];
  lang: ILangState;
  currency: string;
  lookups?: TransactionLookups;
}): TransactionRowData => {
  const { transaction, priceInfos, wallets, accounts, lang, currency } = params;
  const lookups =
    params.lookups ??
    buildTransactionLookups({ priceInfos, wallets, accounts, currency });

  const { amount, unit } = getParsedAmount({
    coinId: transaction.parentAssetId,
    assetId: transaction.assetId,
    unitAbbr: getDefaultUnit(transaction.parentAssetId, transaction.assetId)
      .abbr,
    amount: transaction.amount,
  });

  const { amount: fee, unit: feeUnit } = getParsedAmount({
    coinId: transaction.parentAssetId,
    unitAbbr: getDefaultUnit(transaction.parentAssetId).abbr,
    amount: transaction.fees,
  });

  let displayValue = '$0.00';
  let value = '0.00';
  let displayFeeValue = '$0.00';
  const coinPrice = lookups.priceInfoByAsset.get(transaction.parentAssetId);
  const assetPrice = lookups.priceInfoByAsset.get(transaction.assetId);
  const wallet = lookups.walletById.get(transaction.walletId);
  const account =
    (transaction.parentAccountId
      ? lookups.accountById.get(transaction.parentAccountId)
      : undefined) ?? lookups.accountById.get(transaction.accountId);

  if (coinPrice) {
    const feeInDefaultUnit = convertToUnit({
      amount: transaction.fees,
      fromUnitAbbr: getZeroUnit(transaction.parentAssetId).abbr,
      coinId: transaction.parentAssetId,
      toUnitAbbr: getDefaultUnit(transaction.parentAssetId).abbr,
    });
    const feeValue = new BigNumber(feeInDefaultUnit.amount).multipliedBy(
      coinPrice.latestPrice,
    );
    displayFeeValue = formatDisplayPrice(feeValue, currency);
  }

  if (assetPrice) {
    const amountInDefaultUnit = convertToUnit({
      amount: transaction.amount,
      fromUnitAbbr: getZeroUnit(transaction.parentAssetId, transaction.assetId)
        .abbr,
      coinId: transaction.parentAssetId,
      assetId: transaction.assetId,
      toUnitAbbr: getDefaultUnit(transaction.parentAssetId, transaction.assetId)
        .abbr,
    });
    const formattedValue = formatDisplayPrice(
      new BigNumber(amountInDefaultUnit.amount).multipliedBy(
        assetPrice.latestPrice,
      ),
      currency,
    );
    value = formattedValue;
    displayValue = formattedValue;
  }

  const timestamp = new Date(transaction.timestamp);
  const timeString = formatDate(timestamp, 'h:mm a');
  const dateString = formatDate(timestamp, 'd/M/yy');
  const dateTime = formatDate(timestamp, 'eeee, MMMM d yyyy h:mm a');
  const dateHeader = formatDate(timestamp, 'eeee, MMMM d, yyyy');
  const assetName = getAsset(
    transaction.parentAssetId,
    transaction.assetId,
  ).name;
  const networkName = getAsset(transaction.parentAssetId).name;
  const formattedAmount = formatDisplayAmount(amount, 8);
  const displayAmount = `${formattedAmount.fixed} ${unit.abbr}`;
  const displayAmountWithoutUnit = formattedAmount.fixed;
  const displayAmountUnit = unit.abbr;
  const amountTooltip = `${formattedAmount.complete} ${unit.abbr}`;

  const remarks: string[] = [];
  if (transaction.remarks) {
    for (let i = 0; i < transaction.remarks.length; i += 1) {
      const remark = transaction.remarks[i].trim();
      if (remark) {
        if (transaction.remarks.length === 1) {
          remarks.push(remark);
        } else {
          remarks.push(`${i + 1}. ${remark}`);
        }
      }
    }
  }

  const destinationTag = transaction.extraData?.destinationTag;

  return {
    id: transaction.__id ?? '',
    xpubOrAddress: account?.xpubOrAddress ?? '',
    hash: transaction.hash,
    timestamp: transaction.timestamp,
    time: timeString,
    date: dateString,
    dateHeader,
    dateTime,
    walletAndAccount: `${wallet?.name ?? ''} ${account?.name ?? ''} ${
      account?.derivationScheme ?? ''
    }`,
    assetName,
    accountName: account?.name ?? '',
    accountTag: lodash.upperCase(account?.derivationScheme ?? ''),
    displayAmount,
    amountTooltip,
    displayValue: displayValue,
    displayValueWithoutUnit: value,
    displayValueUnit: currency.toUpperCase(),
    displayFee: `${fee} ${feeUnit.abbr}`,
    displayFeeValue: displayFeeValue,
    amount: parseFloat(amount),
    displayFeeWithoutUnit: fee,
    displayFeeUnit: feeUnit.abbr,
    displayAmountWithoutUnit,
    displayAmountUnit,
    value: parseFloat(value),
    accountIcon: ({ size }: any) => (
      <CoinIcon parentAssetId={transaction.parentAssetId} size={size} />
    ),
    assetIcon: ({ size }: any) => (
      <CoinIcon
        parentAssetId={transaction.parentAssetId}
        assetId={transaction.assetId}
        size={size}
      />
    ),
    status: transaction.status,
    statusText: lodash.capitalize(transaction.status),
    walletName: wallet?.name ?? '',
    type: transaction.type as any,
    typeText: getDisplayTransactionType(transaction, lang.strings),
    explorerLink: getCoinSupport(transaction.familyId).getExplorerLink({
      transaction,
    }),
    txn: transaction,
    remarks,
    network: networkName,
    destinationTag,
    isGroupHeader: false,
  };
};

export const useTransactions = () => {
  const { transactions: allTransactions } = useAppSelector(selectTransactions);
  const { priceInfos } = useAppSelector(selectPriceInfos);
  const { wallets } = useAppSelector(selectWallets);
  const { accounts } = useAppSelector(selectUnHiddenAccounts);
  const { syncState } = useAppSelector(selectAccountSync);
  const lang = useAppSelector(selectLanguage);
  const { currentCurrency } = useAppSelector(selectCurrency);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortedBy, setSortedBy] = useState<TransactionTableHeaderKeys>('time');
  const [isAscending, setIsAscending] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const lookups = useMemo(
    () =>
      buildTransactionLookups({
        priceInfos,
        wallets,
        accounts,
        currency: currentCurrency,
      }),
    [priceInfos, wallets, accounts, currentCurrency],
  );

  const mapRow = useCallback(
    (transaction: ITransaction) =>
      mapTransactionForDisplay({
        transaction,
        priceInfos,
        wallets,
        accounts,
        lang,
        currency: currentCurrency,
        lookups,
      }),
    [priceInfos, wallets, accounts, lang, currentCurrency, lookups],
  );

  const visibleTransactions = useMemo(
    () => allTransactions.filter(t => t.type !== 'hidden'),
    [allTransactions],
  );

  // Back to the first page whenever the order changes.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [sortedBy, isAscending]);

  /**
   * Mapping a row formats amounts, prices and dates, which adds up over a
   * few thousand transactions. By time, the raw rows are ordered first and
   * only the pages scrolled to so far are mapped. By amount, the order
   * depends on the mapped amount, so every row has to be mapped.
   */
  const displayedData = useMemo((): TransactionRowData[] => {
    if (sortedBy === 'time') {
      const page = lodash
        .orderBy(
          visibleTransactions,
          [transactionComparatorMap.time],
          [isAscending ? 'asc' : 'desc'],
        )
        .slice(0, visibleCount)
        .map(mapRow);

      const newList: TransactionRowData[] = [];
      const groupedList = lodash.groupBy(page, t => t.dateHeader);
      for (const [date, groupItems] of Object.entries(groupedList)) {
        newList.push({
          isGroupHeader: true,
          groupText: date,
          id: date,
        } as any);
        newList.push(...groupItems);
      }

      return newList;
    }

    const sortedList = lodash.orderBy(
      visibleTransactions.map(mapRow),
      [transactionComparatorMap[sortedBy]],
      [isAscending ? 'asc' : 'desc'],
    );

    // Only show date on rows when not grouping by date
    return sortedList.map(t => ({ ...t, time: t.date }));
  }, [visibleTransactions, mapRow, sortedBy, isAscending, visibleCount]);

  const hasMore =
    sortedBy === 'time' && visibleCount < visibleTransactions.length;

  const loadMore = useCallback(() => {
    setVisibleCount(count =>
      count < visibleTransactions.length ? count + PAGE_SIZE : count,
    );
  }, [visibleTransactions.length]);

  /** A single row by transaction id, whether or not its page is loaded. */
  const findRow = useCallback(
    (id: string) => {
      const transaction = allTransactions.find(t => t.__id === id);
      return transaction ? mapRow(transaction) : undefined;
    },
    [allTransactions, mapRow],
  );

  const onSort = (columnName: TransactionTableHeaderKeys) => {
    if (sortedBy === columnName) {
      setIsAscending(!isAscending);
      return;
    }
    setSortedBy(columnName);
    setIsAscending(true);
  };

  return useMemo(
    () => ({
      searchTerm,
      setSearchTerm,
      isAscending,
      onSort,
      displayedData,
      transactions: allTransactions,
      sortedBy,
      noData: wallets.length === 0 || accounts.length === 0,
      syncState,
      hasMore,
      loadMore,
      findRow,
    }),
    [
      searchTerm,
      isAscending,
      displayedData,
      sortedBy,
      syncState,
      hasMore,
      loadMore,
      findRow,
      allTransactions,
      wallets.length,
      accounts.length,
    ],
  );
};
