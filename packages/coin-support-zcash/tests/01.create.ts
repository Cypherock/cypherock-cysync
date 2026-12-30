import { describe, expect, test } from '@jest/globals';

import { ZcashSupport } from '../src';

describe('01. Create', () => {
  test('should be able to create Zcash Coin Support', async () => {
    const support = new ZcashSupport();
    expect(support).toBeDefined();
  });
});
