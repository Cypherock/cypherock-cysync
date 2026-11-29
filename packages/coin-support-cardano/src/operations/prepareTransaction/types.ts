import { IPrepareTransactionParams } from '@cypherock/coin-support-interfaces';

import { IPreparedCardanoTransaction } from '../transaction';

export interface IPrepareCardanoTransactionParams
  extends IPrepareTransactionParams {
  txn: IPreparedCardanoTransaction;
}
