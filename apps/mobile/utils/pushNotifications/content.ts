import type { IAccount, IWallet } from '@cypherock/db-interfaces';

import type { LanguageStrings } from '@/constants/i18n';
import { fillTemplate, getNotificationText } from '@/utils/notificationText';

import {
  MAX_INDIVIDUAL_ALERTS,
  type TransactionAlert,
  type TransactionAlertKind,
} from './alerts';

export interface TransactionAlertContent {
  title: string;
  body: string;
  /** Read when the notification is tapped; absent for the summary. */
  data: { type: 'transaction' | 'summary'; transactionId?: string };
}

const titleFor = (
  kind: TransactionAlertKind,
  strings: LanguageStrings,
): string => strings.notifications.push[kind].title;

/**
 * The notifications one detection pass raises: one per event, or a single
 * summary when a pass turns up more than a handful (a long time offline).
 * The body is the line the in-app notification list shows for the same event.
 */
export const buildTransactionAlertContent = ({
  alerts,
  strings,
  wallets,
  accounts,
}: {
  alerts: TransactionAlert[];
  strings: LanguageStrings;
  wallets: IWallet[];
  accounts: IAccount[];
}): TransactionAlertContent[] => {
  if (alerts.length === 0) return [];

  if (alerts.length > MAX_INDIVIDUAL_ALERTS) {
    return [
      {
        title: strings.notifications.push.summary.title,
        body: fillTemplate(strings.notifications.push.summary.description, {
          count: alerts.length,
        }),
        data: { type: 'summary' },
      },
    ];
  }

  const content: TransactionAlertContent[] = [];
  for (const { kind, transaction } of alerts) {
    let body: string;
    try {
      body = getNotificationText({
        txn: transaction,
        wallets,
        accounts,
        strings,
      });
    } catch {
      // An asset this build no longer knows: no unit to name it by.
      continue;
    }
    content.push({
      title: titleFor(kind, strings),
      body,
      data: { type: 'transaction', transactionId: transaction.__id },
    });
  }
  return content;
};
