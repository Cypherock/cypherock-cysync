import { describe, expect, test } from '@jest/globals';

import featureFlags from '../src/featureFlags';

// These switches replace the billing server with canned data and load test
// sessions. They are for local development only and must never be committed
// as on, so the test run that gates every build fails if they are.
describe('development-only feature flags', () => {
  test('COVER_BILLING_MOCK is off', () => {
    expect(featureFlags.COVER_BILLING_MOCK).toBe(false);
  });

  test('COVER_DEV_SESSION is off', () => {
    expect(featureFlags.COVER_DEV_SESSION).toBe(false);
  });
});
