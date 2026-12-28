import { getCoinSupport } from '@cypherock/coin-support';
import {
  convertToUnit,
  formatDisplayAmount,
  formatDisplayPrice,
  getAsset,
  getDefaultUnit,
  getParsedAmount,
  getZeroUnit,
} from '@cypherock/coin-support-utils';
import { coinFamiliesMap } from '@cypherock/coins';
import {
  SvgProps,
  TransactionTableHeaderName,
  TransactionTableStatus,
  useTheme,
} from '@cypherock/cysync-ui';
import { BigNumber } from '@cypherock/cysync-utils';
import {
  IAccount,
  IPriceInfo,
  ITransaction,
  IWallet,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';
import { createSelector } from '@reduxjs/toolkit';
import { format as formatDate } from 'date-fns';
import lodash from 'lodash';
import React, { useCallback, useEffect, useState } from 'react';

import { openHistoryDialog } from '~/actions';
import {
  CoinIcon,
  PrivateSendShieldIcon,
  getPrivateSendBadge,
  isPrivateSendTransaction,
} from '~/components';
import { useCurrency } from '~/context';
import {
  useAccounts,
  useStateToRef,
  useTransactions,
  useWindowSize,
} from '~/hooks';
import {
  selectDiscreetMode,
  selectLanguage,
  selectCurrentCurrencyPriceInfos,
  selectWallets,
  useAppDispatch,
  useAppSelector,
} from '~/store';
import { ILangState } from '~/store/lang';
import { getDisplayTransactionType, transactionIconMap } from '~/utils';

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
  type: string;
  status: TransactionTableStatus;
  statusText: string;
  assetIcon: React.FC<{ width: string; height: string }>;
  accountIcon: React.FC<{ width: string; height: string }>;
  icon: React.FC<SvgProps>;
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
  memo?: string;
  expiryDate?: string;
  startDate?: string;
  choice?: string;
  operation?: string;
  providerUrl?: string;
  iconFill?: string;
}

export const transactionComparatorMap: Record<
  TransactionTableHeaderName,
  string
> = {
  time: 'timestamp',
  asset: 'assetName',
  wallet: 'walletName',
  account: 'accountName',
  walletAndAccount: 'walletAndAccount',
  amount: 'amount',
  value: 'value',
};

const searchFilter = (
  searchTerm: string,
  data: TransactionRowData[] = [],
): TransactionRowData[] => {
  if (!searchTerm) {
    return data;
  }

  return data.filter(
    row =>
      row.accountName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.walletName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.walletAndAccount.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.assetName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.hash.toLowerCase().includes(searchTerm.toLowerCase()) ||
      row.status.toLowerCase().includes(searchTerm.toLowerCase()),
  );
};

const walletAndAccountFilter = (
  walletIds: string[],
  accountIds: string[],
  data: TransactionRowData[] = [],
): TransactionRowData[] => {
  if (walletIds.length === 0 && accountIds.length === 0) return data;

  const walletIdSet = new Set(walletIds);
  const accountIdSet = new Set(accountIds);

  return data.filter(row => {
    if (walletIdSet.size > 0 && !walletIdSet.has(row.txn.walletId))
      return false;
    if (accountIdSet.size > 0 && !accountIdSet.has(row.txn.accountId))
      return false;
    return true;
  });
};

const selector = createSelector(
  [
    selectLanguage,
    selectWallets,
    selectCurrentCurrencyPriceInfos,
    selectDiscreetMode,
    (state, currency: string) => currency,
  ],
  (lang, { wallets }, priceInfos, { active: isDiscreetMode }, currency) => ({
    lang,
    wallets,
    priceInfos,
    isDiscreetMode,
    currency,
  }),
);

const getExtraInfo = (transaction: ITransaction) => {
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
  const memo = transaction.extraData?.memo;
  let operation = transaction.extraData?.operation;
  if (operation) {
    operation = operation.charAt(0).toUpperCase() + operation.slice(1);
  }

  const expiryDate = transaction.extraData?.expiryDate
    ? formatDate(
        new Date(transaction.extraData?.expiryDate),
        'eeee, MMMM d yyyy h:mm a',
      )
    : undefined;
  const startDate = transaction.extraData?.startDate
    ? formatDate(
        new Date(transaction.extraData?.startDate),
        'eeee, MMMM d yyyy h:mm a',
      )
    : undefined;
  const choice = transaction.extraData?.choice;

  return {
    remarks,
    destinationTag,
    memo,
    operation,
    expiryDate,
    startDate,
    choice,
  };
};

const currencyDecimalsCache: Record<string, number> = {};

const getCurrencyDecimals = (currency: string): number => {
  const code = currency?.toUpperCase?.() ?? currency;
  if (currencyDecimalsCache[code] !== undefined) {
    return currencyDecimalsCache[code];
  }

  let decimals = 2;
  try {
    const formatter = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
    });
    decimals = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    decimals = 2;
  }

  currencyDecimalsCache[code] = decimals;
  return decimals;
};

const getDisplayValues = (
  transaction: ITransaction,
  priceInfos: IPriceInfo[],
  isDiscreetMode: boolean,
  currency: string,
) => {
  const currencyDecimals = getCurrencyDecimals(currency);
  let displayValue = formatDisplayPrice('0.00', currency);
  let valueWithoutUnit = new BigNumber(0).toFixed(currencyDecimals);
  let numericValue = 0;
  let displayFeeValue = formatDisplayPrice('0.00', currency);
  const coinPrice = priceInfos.find(
    p =>
      p.assetId === transaction.parentAssetId &&
      p.currency.toLowerCase() === currency.toLowerCase(),
  );
  const assetPrice = priceInfos.find(
    p =>
      p.assetId === transaction.assetId &&
      p.currency.toLowerCase() === currency.toLowerCase(),
  );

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
    const rawValue = new BigNumber(amountInDefaultUnit.amount).multipliedBy(
      assetPrice.latestPrice,
    );
    const isValidValue = !rawValue.isNaN();

    // Keep numeric/unitless values separate from Intl-formatted currency strings so sorting and CSV export stay numeric
    numericValue = isValidValue ? rawValue.toNumber() : 0;
    valueWithoutUnit = isValidValue
      ? rawValue.toFixed(currencyDecimals)
      : new BigNumber(0).toFixed(currencyDecimals);
    displayValue = formatDisplayPrice(rawValue, currency);
  }

  const { amount, unit } = getParsedAmount({
    coinId: transaction.parentAssetId,
    assetId: transaction.assetId,
    unitAbbr: getDefaultUnit(transaction.parentAssetId, transaction.assetId)
      .abbr,
    amount: transaction.amount,
  });

  const { amount: fee, unit: feeUnit } = getParsedAmount({
    coinId: transaction.parentAssetId,
    assetId:
      transaction.familyId === coinFamiliesMap.icp
        ? transaction.assetId
        : undefined,
    // in case of ICP, token txn incur fees from token account only, hence fee unit is also token unit
    unitAbbr: getDefaultUnit(
      transaction.parentAssetId,
      transaction.familyId === coinFamiliesMap.icp
        ? transaction.assetId
        : undefined,
    ).abbr,
    amount: transaction.fees,
  });

  const timestamp = new Date(transaction.timestamp);
  const formattedAmount = formatDisplayAmount(amount, 8);

  return {
    ...getExtraInfo(transaction),
    hash: transaction.hash,
    timestamp: transaction.timestamp,
    accountIcon: ({ width, height }: any) => (
      <CoinIcon
        parentAssetId={transaction.parentAssetId}
        width={width}
        height={height}
      />
    ),
    assetIcon: ({ width, height }: any) => (
      <CoinIcon
        parentAssetId={transaction.parentAssetId}
        assetId={transaction.assetId}
        width={width}
        height={height}
      />
    ),
    icon: transactionIconMap[transaction.type],
    status: transaction.status,
    statusText: lodash.capitalize(transaction.status),
    displayValueWithoutUnit: valueWithoutUnit,
    displayValue: isDiscreetMode ? '****' : displayValue,
    displayValueUnit: currency.toUpperCase(),
    displayFeeValue: isDiscreetMode ? '****' : displayFeeValue,
    displayFee: `${isDiscreetMode ? '****' : fee} ${feeUnit.abbr}`,
    amount: parseFloat(amount),
    displayFeeWithoutUnit: fee,
    displayFeeUnit: feeUnit.abbr,
    value: numericValue,
    time: formatDate(timestamp, 'h:mm a'),
    date: formatDate(timestamp, 'd/M/yy'),
    dateTime: formatDate(timestamp, 'eeee, MMMM d yyyy h:mm a'),
    dateHeader: formatDate(timestamp, 'eeee, MMMM d yyyy'),
    assetName: getAsset(transaction.parentAssetId, transaction.assetId).name,
    network: getAsset(transaction.parentAssetId).name,
    displayAmount: `${isDiscreetMode ? '****' : formattedAmount.fixed} ${
      unit.abbr
    }`,
    displayAmountWithoutUnit: formattedAmount.fixed,
    displayAmountUnit: unit.abbr,
    amountTooltip: isDiscreetMode
      ? undefined
      : `${formattedAmount.complete} ${unit.abbr}`,
  };
};

const findAccount = (
  accounts: IAccount[],
  parentAccountId?: string,
  accountId?: string,
): IAccount | undefined =>
  accounts.find(a => a.__id === parentAccountId) ??
  accounts.find(a => a.__id === accountId);

const getWalletAndAccount = (wallet?: IWallet, account?: IAccount) =>
  `${wallet?.name ?? ''} ${account?.name ?? ''} ${
    account?.derivationScheme ?? ''
  }`;

export const mapTransactionForDisplay = (params: {
  transaction: ITransaction;
  priceInfos: IPriceInfo[];
  wallets: IWallet[];
  accounts: IAccount[];
  lang: ILangState;
  isDiscreetMode: boolean;
  currency: string;
}): TransactionRowData => {
  const { transaction } = params;

  const wallet = params.wallets.find(w => w.__id === transaction.walletId);
  const account = findAccount(
    params.accounts,
    transaction.parentAccountId,
    transaction.accountId,
  );

  const privateSendBadge =
    isPrivateSendTransaction(transaction) && transaction.privateSendData
      ? getPrivateSendBadge(
          transaction.privateSendData.status,
          params.lang.strings,
        )
      : undefined;

  return {
    ...getDisplayValues(
      transaction,
      params.priceInfos,
      params.isDiscreetMode,
      params.currency,
    ),
    ...(privateSendBadge && {
      icon: PrivateSendShieldIcon,
      iconFill: privateSendBadge.color,
    }),
    id: transaction.__id ?? '',
    xpubOrAddress: account?.xpubOrAddress ?? '',
    walletAndAccount: getWalletAndAccount(wallet, account),
    accountName: account?.name ?? '',
    accountTag: lodash.upperCase(account?.derivationScheme ?? ''),
    walletName: wallet?.name ?? '',
    type: getDisplayTransactionType(transaction, params.lang.strings),
    explorerLink: getCoinSupport(transaction.familyId).getExplorerLink({
      transaction,
    }),
    txn: transaction,
    isGroupHeader: false,
    providerUrl: transaction.swapData?.providerUrl ?? '',
  };
};

export interface UseTransactionsProps {
  walletId?: string;
  assetId?: string;
  parentAssetId?: string;
  accountId?: string;
}

export const useDisplayTransactions = ({
  walletId,
  assetId,
  parentAssetId,
  accountId,
}: UseTransactionsProps = {}) => {
  const accounts = useAccounts();
  const allTransactions = useTransactions();
  const { currentCurrency } = useCurrency();
  const { lang, wallets, priceInfos, isDiscreetMode } = useAppSelector(state =>
    selector(state, currentCurrency),
  );

  const refData = useStateToRef({
    lang,
    wallets,
    accounts,
    transactions: allTransactions,
    priceInfos,
    isDiscreetMode,
    walletId,
    assetId,
    parentAssetId,
    accountId,
    currentCurrency,
  });

  const dispatch = useAppDispatch();
  const theme = useTheme();
  const { windowWidth } = useWindowSize();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedWalletIds, setSelectedWalletIds] = useState<string[]>([]);
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [displayedData, setDisplayedData] = useState<TransactionRowData[]>([]);
  const [transactionList, setTransactionList] = useState<TransactionRowData[]>(
    [],
  );

  const [sortedBy, setSortedBy] =
    React.useState<TransactionTableHeaderName>('time');
  const [isAscending, setIsAscending] = useState(false);

  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>(
    {},
  );

  const getDisplayDataList = (list: TransactionRowData[]) => {
    const filterByWalletAndAccount = walletAndAccountFilter(
      selectedWalletIds,
      selectedAccountIds,
      list,
    );
    const filteredData = searchFilter(searchTerm, filterByWalletAndAccount);

    const sortedList = lodash.orderBy(
      filteredData,
      [transactionComparatorMap[sortedBy]],
      [isAscending ? 'asc' : 'desc'],
    );

    if (sortedBy === 'time') {
      const newList: TransactionRowData[] = [];
      const groupedList = lodash.groupBy(sortedList, t => t.dateHeader);
      for (const [date, groupItems] of Object.entries(groupedList)) {
        newList.push({ isGroupHeader: true, groupText: date, id: date } as any);
        newList.push(...groupItems);
      }

      return newList;
    }

    // Only show date on rows when not grouping by date
    return sortedList.map(t => ({ ...t, time: t.date }));
  };

  const parseTransactionsList = () => {
    const mappedTransactions: TransactionRowData[] =
      refData.current.transactions
        .filter(t => {
          if (t.type === TransactionTypeMap.hidden) {
            return false;
          }
          if (
            refData.current.walletId &&
            t.walletId !== refData.current.walletId
          ) {
            return false;
          }
          if (
            refData.current.assetId &&
            t.assetId !== refData.current.assetId
          ) {
            return false;
          }
          if (
            refData.current.parentAssetId &&
            t.parentAssetId !== refData.current.parentAssetId
          ) {
            return false;
          }
          if (
            refData.current.accountId &&
            t.accountId !== refData.current.accountId
          ) {
            return false;
          }

          if (!refData.current.accounts.find(a => a.__id === t.accountId)) {
            return false;
          }

          return true;
        })
        .map(t =>
          mapTransactionForDisplay({
            transaction: t,
            isDiscreetMode: refData.current.isDiscreetMode,
            priceInfos: refData.current.priceInfos,
            wallets: refData.current.wallets,
            accounts: refData.current.accounts,
            lang: refData.current.lang,
            currency: refData.current.currentCurrency,
          }),
        );

    setTransactionList(mappedTransactions);
  };

  const debounceParseTransactionList = useCallback(
    lodash.throttle(parseTransactionsList, 4000, { leading: true }),
    [],
  );

  const debounceParseTransactionListOnUserAction = useCallback(
    lodash.throttle(parseTransactionsList, 500, { leading: true }),
    [],
  );

  useEffect(() => {
    debounceParseTransactionList();
  }, [allTransactions, priceInfos, wallets, accounts]);

  useEffect(() => {
    debounceParseTransactionListOnUserAction();
  }, [
    isDiscreetMode,
    lang,
    walletId,
    assetId,
    parentAssetId,
    accountId,
    currentCurrency,
  ]);

  useEffect(() => {
    setDisplayedData(getDisplayDataList(transactionList));
  }, [
    searchTerm,
    isAscending,
    sortedBy,
    transactionList,
    selectedWalletIds,
    selectedAccountIds,
  ]);

  const onSort = (columnName: TransactionTableHeaderName) => {
    if (sortedBy === columnName) {
      setIsAscending(!isAscending);
      return;
    }
    setSortedBy(columnName);
    setIsAscending(true);
  };

  const handleTransactionTableRow = useCallback(
    (txn: TransactionRowData) => {
      dispatch(openHistoryDialog({ txn: txn.txn }));
    },
    [dispatch],
  );

  const onRowExpand = useCallback((row: TransactionRowData, value: boolean) => {
    setExpandedRowIds(r => {
      const copy = structuredClone(r);
      copy[row.id] = value;
      return copy;
    });
  }, []);

  return {
    strings: lang.strings,
    transactionList,
    lang,
    searchTerm,
    setSearchTerm,
    selectedWalletIds,
    setSelectedWalletIds,
    selectedAccountIds,
    setSelectedAccountIds,
    isAscending,
    onSort,
    handleTransactionTableRow,
    displayedData,
    sortedBy,
    dispatch,
    isSmallScreen: windowWidth < (theme.screenSizes.lg as any),
    expandedRowIds,
    onRowExpand,
  };
};
