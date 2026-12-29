const { getCoinSupport } = require('@cypherock/coin-support');
import {
  IBalanceHistory,
  IGetAccountHistoryResult,
} from '@cypherock/coin-support-interfaces';
import { BigNumber, PromiseQueue } from '@cypherock/cysync-utils';
// BigNumber is kept only for the final totalValue accumulation (precision);
// all interpolation arithmetic uses plain JS numbers.
import {
  IDatabase,
  IAccount,
  ITransaction,
  IPriceHistory,
  IPriceInfo,
} from '@cypherock/db-interfaces';
import logger from '../logger';

const getClosestTimestamps = (
  sortedHistory: IGetAccountHistoryResult['history'],
  timestamp: number,
): [number, number] | undefined => {
  if (sortedHistory.length === 0) return undefined;

  let lo = 0,
    hi = sortedHistory.length - 1;

  if (sortedHistory[lo].timestamp === timestamp) return [timestamp, timestamp];
  if (sortedHistory[hi].timestamp === timestamp) return [timestamp, timestamp];

  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const t = sortedHistory[mid].timestamp;
    if (t === timestamp) return [timestamp, timestamp];
    if (t < timestamp) lo = mid + 1;
    else hi = mid - 1;
  }

  if (hi < 0 || lo >= sortedHistory.length) return undefined;
  return [sortedHistory[hi].timestamp, sortedHistory[lo].timestamp];
};

/**
 * coin-support prices every timestamp its stored price history does not
 * cover at '0', so a held asset whose history is short or missing looks
 * worthless at the start of the range and the change reads as it arriving
 * from nothing ("+38.57%" on a flat portfolio, "100%" on one asset). Treat
 * such a point as a gap instead: carry the nearest later known price back
 * over it, so only real price and balance moves show as change.
 *
 * `points` must be sorted by timestamp; it is updated in place.
 */
export const carryPriceBackward = (
  points: { balance: number; value: number }[],
) => {
  let unitPrice: number | undefined;
  for (let i = points.length - 1; i >= 0; i--) {
    const point = points[i];
    if (!(point.balance > 0)) continue;
    if (point.value > 0) {
      unitPrice = point.value / point.balance;
    } else if (unitPrice !== undefined) {
      point.value = point.balance * unitPrice;
    }
  }
};

const getAccounts = (params: {
  allAccounts: IAccount[];
  accountId?: string;
  assetId?: string;
  parentAssetId?: string;
  walletId?: string;
}) => {
  const { allAccounts, accountId, assetId, parentAssetId, walletId } = params;
  return allAccounts.filter(a => {
    let match = true;
    if (accountId) {
      match = a.__id === accountId;
    }
    if (assetId) {
      match = match && a.assetId === assetId;
    }
    if (parentAssetId) {
      match = match && a.parentAssetId === parentAssetId;
    }
    if (walletId) {
      match = match && a.walletId === walletId;
    }
    return match;
  });
};

export const getBalanceHistory = async (params: {
  db?: IDatabase;
  days: 1 | 7 | 30 | 365;
  currency: string;
  accountId?: string;
  assetId?: string;
  parentAssetId?: string;
  walletId?: string;
  accounts: IAccount[];
  transactions: ITransaction[];
  priceHistories: IPriceHistory[];
  priceInfos: IPriceInfo[];
  maxDataPoints?: number;
}): Promise<{ balanceHistory: IBalanceHistory[]; totalValue: string }> => {
  const {
    db,
    days,
    assetId,
    parentAssetId,
    accountId,
    walletId,
    currency,
    accounts: allAccounts,
    transactions,
    priceHistories,
    priceInfos,
    maxDataPoints,
  } = params;

  const balanceHistoryList: IGetAccountHistoryResult[] = [];
  const accounts = getAccounts({
    allAccounts,
    accountId,
    assetId,
    parentAssetId,
    walletId,
  });

  if (accounts.length <= 0) {
    return { balanceHistory: [], totalValue: '0' };
  }

  const txByAccount = new Map<string, ITransaction[]>();
  for (let i = 0; i < transactions.length; i++) {
    const t = transactions[i];
    let arr = txByAccount.get(t.accountId);
    if (!arr) {
      arr = [];
      txByAccount.set(t.accountId, arr);
    }
    arr.push(t);
  }

  const priceHistoryByKey = new Map<string, IPriceHistory[]>();
  for (let i = 0; i < priceHistories.length; i++) {
    const p = priceHistories[i];
    const key = `${p.assetId}|${p.currency}`;
    let arr = priceHistoryByKey.get(key);
    if (!arr) {
      arr = [];
      priceHistoryByKey.set(key, arr);
    }
    arr.push(p);
  }

  const priceInfoByKey = new Map<string, IPriceInfo[]>();
  for (let i = 0; i < priceInfos.length; i++) {
    const p = priceInfos[i];
    const key = `${p.assetId}|${p.currency}`;
    let arr = priceInfoByKey.get(key);
    if (!arr) {
      arr = [];
      priceInfoByKey.set(key, arr);
    }
    arr.push(p);
  }

  const tasks = accounts.map(account => () => {
    const coinSupport = getCoinSupport(account.familyId);
    const key = `${account.assetId}|${currency}`;
    return coinSupport.getAccountHistory({
      db,
      accountId: account.__id ?? '',
      account,
      currency,
      days,
      priceHistories: priceHistoryByKey.get(key) ?? [],
      transactions: txByAccount.get(account.__id ?? '') ?? [],
      priceInfos: priceInfoByKey.get(key) ?? [],
      maxDataPoints,
    });
  });

  const queue = new PromiseQueue<IGetAccountHistoryResult>({
    tasks,
    concurrentCount: 10,
    onNext: result => {
      balanceHistoryList.push(result);
    },
    onError: error => {
      logger.error(error);
    },
    onComplete: () => {},
  });

  await queue.run();

  balanceHistoryList.forEach(b =>
    b.history.sort((a, b) => a.timestamp - b.timestamp),
  );

  if (balanceHistoryList.length === 0)
    return { balanceHistory: [], totalValue: '0' };

  // Convert history strings to numbers once, upfront, so the hot loop uses
  // plain arithmetic instead of BigNumber object allocation per point.
  const parsedHistories = balanceHistoryList.map(b => {
    const points = b.history.map(h => ({
      timestamp: h.timestamp,
      balance: Number(h.balance),
      value: Number(h.value),
    }));
    carryPriceBackward(points);
    return {
      currentValue: b.currentValue,
      sortedHistory: b.history,
      historyMap: new Map(points.map(p => [p.timestamp, p])),
    };
  });

  const timestampList = parsedHistories[0].sortedHistory.map(b => b.timestamp);

  const allCoinHistoryData: IGetAccountHistoryResult['history'] = [];

  for (let i = 0; i < timestampList.length; i++) {
    const target = timestampList[i];
    let allCoinValue = 0;
    let allCoinBalance = 0;
    let addedAllCoins = true;

    for (let j = 0; j < parsedHistories.length; j++) {
      const { sortedHistory, historyMap } = parsedHistories[j];

      const brackets = getClosestTimestamps(sortedHistory, target);
      if (!brackets) {
        addedAllCoins = false;
        break;
      }

      const h1 = historyMap.get(brackets[0]);
      const h2 = historyMap.get(brackets[1]);
      if (!h1 || !h2) {
        addedAllCoins = false;
        break;
      }

      const timeRange = h2.timestamp - h1.timestamp;
      const offset = target - h1.timestamp;
      const valueSlope =
        timeRange === 0 ? 0 : (h2.value - h1.value) / timeRange;
      const balanceSlope =
        timeRange === 0 ? 0 : (h2.balance - h1.balance) / timeRange;

      allCoinValue += h1.value + valueSlope * offset;
      allCoinBalance += h1.balance + balanceSlope * offset;
    }

    if (addedAllCoins) {
      allCoinHistoryData.push({
        timestamp: target,
        balance: String(allCoinBalance),
        value: String(allCoinValue),
      });
    }
  }

  return {
    balanceHistory: allCoinHistoryData,
    totalValue: balanceHistoryList
      .reduce((a, b) => {
        return a.plus(new BigNumber(b.currentValue));
      }, new BigNumber(0))
      .toString(),
  };
};
