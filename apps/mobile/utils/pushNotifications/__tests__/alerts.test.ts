import type { ITransaction } from '@cypherock/db-interfaces';

import { detectTransactionAlerts, LEDGER_RETENTION_MS } from '../alerts';

const T0 = 1_700_000_000_000;

const txn = (overrides: Partial<ITransaction>): ITransaction =>
  ({
    __id: 'txn-1',
    accountId: 'acc-1',
    hash: '0xabc',
    type: 'receive',
    status: 'success',
    timestamp: T0 + 1000,
    ...overrides,
  }) as ITransaction;

describe('detectTransactionAlerts', () => {
  it('records a newly seen account without replaying its history', () => {
    const { alerts, ledger } = detectTransactionAlerts({
      transactions: [txn({ timestamp: T0 - 1000 })],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    });

    expect(alerts).toEqual([]);
    expect(ledger.accounts['acc-1']).toBe(T0);
    expect(ledger.seen).toEqual({});
  });

  it('announces a transaction that arrives after the account was seen, once', () => {
    const seeded = detectTransactionAlerts({
      transactions: [],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    }).ledger;

    const first = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: seeded,
      now: T0 + 2000,
    });
    expect(first.alerts.map(a => a.kind)).toEqual(['received']);

    const second = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: first.ledger,
      now: T0 + 3000,
    });
    expect(second.alerts).toEqual([]);
  });

  it('announces a pending send when it settles or fails', () => {
    const pending = detectTransactionAlerts({
      transactions: [
        txn({ type: 'send', status: 'pending', timestamp: T0 - 1000 }),
      ],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    });
    expect(pending.alerts).toEqual([]);
    expect(pending.ledger.seen['txn-1'].open).toBe(true);

    const settled = detectTransactionAlerts({
      transactions: [
        txn({ type: 'send', status: 'success', timestamp: T0 - 1000 }),
      ],
      accountIds: ['acc-1'],
      ledger: pending.ledger,
      now: T0 + 1000,
    });
    expect(settled.alerts.map(a => a.kind)).toEqual(['sent']);

    const failed = detectTransactionAlerts({
      transactions: [
        txn({ type: 'send', status: 'failed', timestamp: T0 - 1000 }),
      ],
      accountIds: ['acc-1'],
      ledger: pending.ledger,
      now: T0 + 1000,
    });
    expect(failed.alerts.map(a => a.kind)).toEqual(['sendFailed']);
  });

  it('ignores hidden rows and forgets removed accounts', () => {
    const seeded = detectTransactionAlerts({
      transactions: [],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    }).ledger;

    const hidden = detectTransactionAlerts({
      transactions: [txn({ type: 'hidden' })],
      accountIds: ['acc-1'],
      ledger: seeded,
      now: T0 + 2000,
    });
    expect(hidden.alerts).toEqual([]);

    const removed = detectTransactionAlerts({
      transactions: [],
      accountIds: [],
      ledger: seeded,
      now: T0 + 2000,
    });
    expect(removed.ledger.accounts).toEqual({});
  });

  it('never announces a row first seen after the retention window, on any pass', () => {
    const seeded = detectTransactionAlerts({
      transactions: [],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    }).ledger;
    const muchLater = T0 + LEDGER_RETENTION_MS + 60_000;

    const first = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: seeded,
      now: muchLater,
    });
    expect(first.alerts).toEqual([]);

    const second = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: first.ledger,
      now: muchLater + 1000,
    });
    expect(second.alerts).toEqual([]);
  });

  it('does not announce a row again once its ledger entry has expired', () => {
    const seeded = detectTransactionAlerts({
      transactions: [],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    }).ledger;
    const announced = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: seeded,
      now: T0 + 2000,
    });
    expect(announced.alerts).toHaveLength(1);

    const expired = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: announced.ledger,
      now: T0 + LEDGER_RETENTION_MS + 60_000,
    });
    expect(expired.alerts).toEqual([]);
    expect(expired.ledger.seen).toEqual({});

    const after = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: expired.ledger,
      now: T0 + LEDGER_RETENTION_MS + 120_000,
    });
    expect(after.alerts).toEqual([]);
  });

  it('drops settled rows past the retention window', () => {
    const seeded = detectTransactionAlerts({
      transactions: [],
      accountIds: ['acc-1'],
      ledger: null,
      now: T0,
    }).ledger;
    const seen = detectTransactionAlerts({
      transactions: [txn({})],
      accountIds: ['acc-1'],
      ledger: seeded,
      now: T0 + 2000,
    }).ledger;

    const later = detectTransactionAlerts({
      transactions: [],
      accountIds: ['acc-1'],
      ledger: seen,
      now: T0 + LEDGER_RETENTION_MS + 5000,
    });
    expect(later.ledger.seen).toEqual({});
  });
});
