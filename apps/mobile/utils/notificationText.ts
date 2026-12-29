import {
  IAccount,
  ITransaction,
  IWallet,
  TransactionTypeMap,
} from '@cypherock/db-interfaces';
import { getDefaultUnit, getParsedAmount } from '@cypherock/coin-support-utils';

import type { LanguageStrings } from '@/constants/i18n';
import { getDisplayTransactionType } from '@/utils/transactions';

/** Fills `${name}` placeholders; an unknown name is left as its own text. */
export const fillTemplate = (
  template: string,
  variables: Record<string, string | number | undefined>,
) =>
  template
    .split(/\${(.*?)}/g)
    .map((part, index) => (index % 2 === 1 ? (variables[part] ?? part) : part))
    .join('');

/**
 * One line describing a transaction: the amount, what happened to it and
 * where. Shared by the in-app notification list and the phone notification,
 * which tell the same event.
 */
export const getNotificationText = (params: {
  txn: ITransaction;
  wallets: IWallet[];
  accounts: IAccount[];
  strings: LanguageStrings;
}): string => {
  const { txn, wallets, accounts, strings } = params;

  const { amount, unit } = getParsedAmount({
    coinId: txn.parentAssetId,
    assetId: txn.assetId,
    unitAbbr: getDefaultUnit(txn.parentAssetId, txn.assetId).abbr,
    amount: txn.amount,
  });

  const account = accounts.find(
    a =>
      (txn.parentAccountId && a.__id === txn.parentAccountId) ||
      txn.accountId === a.__id,
  );

  const vars = {
    amount,
    unit: unit.abbr,
    address: txn.outputs[0]?.address,
    walletName: wallets.find(w => w.__id === txn.walletId)?.name,
    accountName: account?.name,
    type: getDisplayTransactionType(txn, strings).toLowerCase(),
  };

  if (txn.type === TransactionTypeMap.send) {
    return fillTemplate(
      txn.outputs.length > 1
        ? strings.notifications.sendTransactionMultiple
        : strings.notifications.sendTransaction,
      vars,
    );
  }

  const receiveStr = fillTemplate(
    strings.notifications.receiveTransaction,
    vars,
  );

  if (account?.derivationScheme) {
    return `${receiveStr} [${account.derivationScheme.toUpperCase()}]`;
  }

  return receiveStr;
};
