import { IZshieldRunner } from '@cypherock/coin-support-zcash';
import { WorkerFunctions } from '@cypherock/cysync-core-workers';

import { createWorkerFunctionCaller } from './worker';

const warmUpInWorker = createWorkerFunctionCaller<undefined, undefined>(
  WorkerFunctions.warmUpZcashShielded,
  true,
);

// Proving a u1 Zcash send takes 10 to 20 s: run it in the web worker, not on the UI thread
export const zshieldWorkerRunner: IZshieldRunner = {
  build: createWorkerFunctionCaller<string, string>(
    WorkerFunctions.buildZcashShielded,
    true,
  ),
  warmUp: async () => {
    await warmUpInWorker(undefined);
  },
};
