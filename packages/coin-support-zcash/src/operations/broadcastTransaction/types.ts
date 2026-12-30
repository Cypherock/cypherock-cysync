import { IBroadcastTransactionParams } from '@cypherock/coin-support-interfaces';

import { IPreparedZcashTransaction } from '../transaction';

export interface IBroadcastZcashTransactionParams
  extends IBroadcastTransactionParams<string> {
  transaction: IPreparedZcashTransaction;
}
