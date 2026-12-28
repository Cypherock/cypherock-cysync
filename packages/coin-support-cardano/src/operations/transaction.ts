import {
  IPreparedTransaction,
  IPreparedTransactionOutput,
} from '@cypherock/coin-support-interfaces';
import { CardanoNetwork } from '@cypherock/coins';

import { ICardanoProtocolParams, ICardanoUtxo } from '../services';
import { ICardanoAccountAddress, ICardanoTxOutput } from '../utils';

/** All amounts are in lovelace */
export interface IPreparedCardanoTransaction extends IPreparedTransaction {
  userInputs: {
    outputs: IPreparedTransactionOutput[];
    isSendAll: boolean;
  };
  validation: {
    outputs: boolean[];
    hasEnoughBalance: boolean;
    isValidFee: boolean;
    ownOutputAddressNotAllowed: boolean[];
    zeroAmountNotAllowed: boolean;
    /** output carries less than the ledger's minimum lovelace per UTxO */
    amountBelowMinimum: boolean[];
  };
  staticData: {
    network: CardanoNetwork;
    params: ICardanoProtocolParams;
  };
  computedData: {
    /** ADA-only UTxOs spent by the transaction */
    inputs: ICardanoUtxo[];
    /** recipient output(s) followed by the change output, if any */
    outputs: ICardanoTxOutput[];
    fee: string;
    changeAmount: string;
    /** slot after which the transaction is invalid */
    ttl: number;
    /** minimum lovelace for the recipient output */
    minOutputAmount: string;
    /** the account addresses that sign, one per distinct input address */
    signers: ICardanoAccountAddress[];
    /** where the change output goes, a fresh internal address */
    change?: ICardanoAccountAddress;
  };
}
