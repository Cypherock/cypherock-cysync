import { describe, expect, test } from '@jest/globals';

import featureFlags from '../src/featureFlags';
import { resolveFeatureFlags } from '../src/preload/featureFlags';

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

describe('resolveFeatureFlags', () => {
  const committed = {
    ...featureFlags,
    COVER_AUTO_RENEW: false,
    COVER_BILLING_MOCK: false,
    COVER_DEV_SESSION: false,
  };
  const packaged = { IS_PRODUCTION: 'true', VENDOR: 'default' as const };

  test('turns cover auto-renewal on for its test and pre-release builds', () => {
    for (const CHANNEL of ['inheritance-auto-renewal', 'pre']) {
      const flags = resolveFeatureFlags(committed, { ...packaged, CHANNEL });

      expect(flags.COVER_AUTO_RENEW).toBe(true);
      expect(flags.COVER_BILLING_MOCK).toBe(false);
      expect(flags.COVER_DEV_SESSION).toBe(false);
    }
  });

  test('leaves cover auto-renewal off on every other channel', () => {
    for (const CHANNEL of ['latest', 'dev', 'beta', 'beta2test', 'rc']) {
      const flags = resolveFeatureFlags(committed, { ...packaged, CHANNEL });

      expect(flags.COVER_AUTO_RENEW).toBe(false);
    }
  });

  test('keeps everything cover-related off for the odix vendor', () => {
    const flags = resolveFeatureFlags(
      { ...committed, COVER_BILLING_MOCK: true, COVER_DEV_SESSION: true },
      {
        IS_PRODUCTION: 'false',
        VENDOR: 'odix',
        CHANNEL: 'inheritance-auto-renewal',
      },
    );

    expect(flags.COVER).toBe(false);
    expect(flags.COVER_AUTO_RENEW).toBe(false);
    expect(flags.COVER_BILLING_MOCK).toBe(false);
    expect(flags.COVER_DEV_SESSION).toBe(false);
  });

  test('switches the development aids off in any packaged build', () => {
    const flags = resolveFeatureFlags(
      { ...committed, COVER_BILLING_MOCK: true, COVER_DEV_SESSION: true },
      { ...packaged, CHANNEL: 'inheritance-auto-renewal' },
    );

    expect(flags.COVER_BILLING_MOCK).toBe(false);
    expect(flags.COVER_DEV_SESSION).toBe(false);
  });

  test('does not change the committed flags when run from source', () => {
    const flags = resolveFeatureFlags(committed, {
      IS_PRODUCTION: 'false',
      VENDOR: 'default',
      CHANNEL: 'latest',
    });

    expect(flags).toEqual(committed);
  });
});
