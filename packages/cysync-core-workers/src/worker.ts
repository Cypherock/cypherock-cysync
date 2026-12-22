// Worker entry (parcel builds lib/index.js from this). Kept out of index.ts so
// the app's renderer bundle, which only needs WorkerFunctions, does not pull in
// the worker code (the Zcash WASM alone is 4 MB).
import { createBcryptHash, verifyBcryptHash } from './bcrypt';
import { calculatePortfolioGraphData } from './graph';
import { addWorkerHandlers, IHandler, initWorker } from './utils';
import { buildZcashShielded, warmUpZcashShielded } from './zcash';

import { WorkerFunctions } from './index';

const handlers: IHandler[] = [
  {
    name: WorkerFunctions.calculatePortfolioGraphData,
    func: calculatePortfolioGraphData,
  },
  {
    name: WorkerFunctions.createBcryptHash,
    func: createBcryptHash,
  },
  {
    name: WorkerFunctions.verifyBcryptHash,
    func: verifyBcryptHash,
  },
  {
    name: WorkerFunctions.buildZcashShielded,
    func: buildZcashShielded,
  },
  {
    name: WorkerFunctions.warmUpZcashShielded,
    func: warmUpZcashShielded,
  },
];

if (globalThis.document === undefined) {
  addWorkerHandlers(handlers);
  initWorker();
}
