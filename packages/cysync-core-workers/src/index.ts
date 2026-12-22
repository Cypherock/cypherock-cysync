export const WorkerFunctions = {
  calculatePortfolioGraphData: 'calculatePortfolioGraphData',
  createBcryptHash: 'createBcryptHash',
  verifyBcryptHash: 'verifyBcryptHash',
  buildZcashShielded: 'buildZcashShielded',
  warmUpZcashShielded: 'warmUpZcashShielded',
};

export * from './graph/types';
export type { CalculatePortfolioGraphDataType } from './graph';
export * from './bcrypt/types';
