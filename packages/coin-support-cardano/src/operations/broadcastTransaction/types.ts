import { IBroadcastTransactionParams } from '@cypherock/coin-support-interfaces';

import { IPreparedCardanoTransaction } from '../transaction';

export interface IBroadcastCardanoTransactionParams
  extends IBroadcastTransactionParams<string> {
  transaction: IPreparedCardanoTransaction;
}
