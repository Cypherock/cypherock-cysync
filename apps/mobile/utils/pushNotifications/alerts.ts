import {
  TransactionTypeMap,
  type ITransaction,
} from '@cypherock/db-interfaces';

export type TransactionAlertKind = 'received' | 'sent' | 'sendFailed';

export interface TransactionAlert {
  kind: TransactionAlertKind;
  transaction: ITransaction;
}

/**
 * What the notifier has already seen, persisted between passes so an event is
 * announced once: across restarts, and whichever of the open app or the
 * background task notices it first.
 */
export interface TransactionAlertLedger {
  version: 1;
  /**
   * When each account was first seen. A transaction first seen with an older
   * timestamp is history the account came with (a QR import), not news.
   */
  accounts: Record<string, number>;
  /** Last state seen per transaction worth watching, keyed by row id. */
  seen: Record<
    string,
    { state: string; accountId: string; at: number; open: boolean }
  >;
}

export const createTransactionAlertLedger = (): TransactionAlertLedger => ({
  version: 1,
  accounts: {},
  seen: {},
});

/** More events than this in one pass become a single summary notification. */
export const MAX_INDIVIDUAL_ALERTS = 3;

/**
 * Settled rows older than this are dropped from the ledger, and a row first
 * seen when it is already this old is not announced.
 */
export const LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

// Rows store epoch ms; tolerate seconds from older writers.
const timestampMs = (row: ITransaction) =>
  row.timestamp > 0 && row.timestamp < 1e12
    ? row.timestamp * 1000
    : row.timestamp;

const rowKey = (row: ITransaction) =>
  row.__id ?? `${row.accountId}:${row.type}:${row.hash}`;

const rowState = (row: ITransaction) => `${row.type}:${row.status}`;

/** Still able to change, so worth remembering even if it predates the account. */
const isOpen = (row: ITransaction) => row.status === 'pending';

const alertFor = (row: ITransaction): TransactionAlertKind | undefined => {
  if (row.type === TransactionTypeMap.receive) {
    return row.status === 'success' ? 'received' : undefined;
  }
  if (row.type === TransactionTypeMap.send) {
    if (row.status === 'success') return 'sent';
    if (row.status === 'failed') return 'sendFailed';
  }
  return undefined;
};

/**
 * Diffs the transaction table against what was seen last time and returns the
 * events to announce plus the ledger to store.
 *
 * - An account seen for the first time is recorded silently, so importing one
 *   never replays its history.
 * - A row is announced when it reaches an announceable state it was not in
 *   before: a receive or send settling, or a send failing.
 * - A row first seen with a timestamp from before its account was seen is
 *   history, recorded only if it can still change.
 * - A row first seen more than the retention window after it happened (the
 *   app was not opened for a long time) is history too.
 *
 * `accountIds` is the full set of accounts the rows belong to; accounts that
 * are gone are dropped, so one removed and imported again starts afresh.
 */
export const detectTransactionAlerts = ({
  transactions,
  accountIds,
  ledger: previous,
  now,
}: {
  transactions: ITransaction[];
  accountIds: string[];
  ledger: TransactionAlertLedger | null;
  now: number;
}): { alerts: TransactionAlert[]; ledger: TransactionAlertLedger } => {
  const ledger: TransactionAlertLedger =
    previous?.version === 1 && previous.accounts && previous.seen
      ? {
          version: 1,
          accounts: { ...previous.accounts },
          seen: { ...previous.seen },
        }
      : createTransactionAlertLedger();

  const current = new Set(accountIds);
  for (const id of Object.keys(ledger.accounts)) {
    if (!current.has(id)) delete ledger.accounts[id];
  }
  for (const [key, entry] of Object.entries(ledger.seen)) {
    if (!current.has(entry.accountId)) delete ledger.seen[key];
  }
  for (const id of accountIds) {
    if (ledger.accounts[id] === undefined) ledger.accounts[id] = now;
  }

  const alerts: TransactionAlert[] = [];
  for (const row of transactions) {
    if (row.type === TransactionTypeMap.hidden) continue;

    let seededAt = ledger.accounts[row.accountId];
    if (seededAt === undefined) {
      // Rows can land before the account list catches up with them.
      seededAt = now;
      ledger.accounts[row.accountId] = now;
    }

    const key = rowKey(row);
    const state = rowState(row);
    const at = timestampMs(row);
    const before = ledger.seen[key];

    if (before?.state === state) continue;

    // Entries older than the retention window are dropped below, so a row
    // that old must never count as news: it would be announced, forgotten
    // and announced again on every pass.
    const isRecent = now - at <= LEDGER_RETENTION_MS;
    const isNews = before !== undefined || (at >= seededAt && isRecent);
    if (!isNews && !isOpen(row)) continue;

    ledger.seen[key] = {
      state,
      accountId: row.accountId,
      at,
      open: isOpen(row),
    };
    if (!isNews) continue;

    const kind = alertFor(row);
    if (kind) alerts.push({ kind, transaction: row });
  }

  for (const [key, entry] of Object.entries(ledger.seen)) {
    if (!entry.open && now - entry.at > LEDGER_RETENTION_MS) {
      delete ledger.seen[key];
    }
  }

  return { alerts, ledger };
};
