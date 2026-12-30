import { IPrepareTransactionParams } from '@cypherock/coin-support-interfaces';

import { IPreparedZcashTransaction } from '../transaction';

export interface IPrepareZcashTransactionParams
  extends IPrepareTransactionParams {
  txn: IPreparedZcashTransaction;
}
