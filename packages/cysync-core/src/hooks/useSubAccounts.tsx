import {
  formatDisplayAmount,
  formatDisplayPrice,
  getAsset,
  getDefaultUnit,
  getParsedAmount,
} from '@cypherock/coin-support-utils';
import { BigNumber } from '@cypherock/cysync-utils';
import { AccountTypeMap } from '@cypherock/db-interfaces';
import { createSelector } from '@reduxjs/toolkit';
import React, { useMemo } from 'react';

import {
  CoinIcon,
  selectDiscreetMode,
  selectCurrentCurrencyPriceInfos,
  useAppSelector,
  useCurrency,
} from '..';
import { useAccounts } from './useAccounts';

export interface UseSubAccountsProps {
  accountId: string;
}

const selector = createSelector(
  [
    selectCurrentCurrencyPriceInfos,
    selectDiscreetMode,
    (state, currency: string) => currency,
  ],
  (priceInfos, { active }, currency) => ({
    priceInfos,
    isDiscreetMode: active,
    currency,
  }),
);

export const useSubAccounts = ({ accountId }: UseSubAccountsProps) => {
  const accounts = useAccounts();
  const { currentCurrency } = useCurrency();
  const { priceInfos, isDiscreetMode } = useAppSelector(state =>
    selector(state, currentCurrency),
  );

  const subAccounts = useMemo(
    () =>
      accounts
        .filter(
          a =>
            a.type === AccountTypeMap.subAccount &&
            a.parentAccountId === accountId,
        )
        .map(r => {
          const { amount, unit } = getParsedAmount({
            coinId: r.parentAssetId,
            assetId: r.assetId,
            unitAbbr: getDefaultUnit(r.parentAssetId, r.assetId).abbr,
            amount: r.balance,
          });

          const asset = getAsset(r.parentAssetId, r.assetId);

          const latestPrice =
            priceInfos.find(p => p.assetId === r.assetId)?.latestPrice ?? '0';

          const value = new BigNumber(amount)
            .multipliedBy(latestPrice)
            .toString();

          const formattedAmount = formatDisplayAmount(amount);
          const displayAmount = `${
            isDiscreetMode ? '****' : formattedAmount.fixed
          } ${unit.abbr}`;
          const amountTooltip = isDiscreetMode
            ? undefined
            : `${formattedAmount.complete} ${unit.abbr}`;

          return {
            id: r.__id ?? '',
            // Sort by decimal-adjusted token amount rather than raw base units (e.g., 6-decimal vs 18-decimal tokens)
            amount: new BigNumber(amount).toNumber(),
            value: new BigNumber(value).toNumber(),
            assetAbbr: asset.abbr,
            assetName: asset.name,
            assetIcon: (
              <CoinIcon
                parentAssetId={r.parentAssetId}
                assetId={r.assetId}
                size="24px"
              />
            ),
            displayAmount,
            amountTooltip,
            displayValue: isDiscreetMode
              ? '****'
              : formatDisplayPrice(value, currentCurrency),
          };
        }),
    [accountId, accounts, priceInfos, isDiscreetMode, currentCurrency],
  );

  return {
    subAccounts,
  };
};
