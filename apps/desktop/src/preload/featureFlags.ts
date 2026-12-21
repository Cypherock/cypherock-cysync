import { ICysyncEnv } from '@cypherock/cysync-interfaces';

import featureFlags from '../featureFlags';

export type FeatureFlags = typeof featureFlags;

type FeatureFlagEnv = Partial<
  Pick<ICysyncEnv, 'VENDOR' | 'CHANNEL' | 'IS_PRODUCTION'>
>;

// The auto-update channel of builds made for internal testing.
const DEV_CHANNEL = 'dev';

/**
 * Applies the vendor, channel and build overrides on top of the committed
 * feature flags.
 */
export const resolveFeatureFlags = (
  flags: FeatureFlags,
  env: FeatureFlagEnv,
): FeatureFlags => {
  const resolved = { ...flags };

  // Cover auto-renewal is switched on for dev-channel builds only.
  if (env.CHANNEL === DEV_CHANNEL) {
    resolved.COVER_AUTO_RENEW = true;
  }

  // Local development aids never run in a packaged or production build.
  if (env.IS_PRODUCTION !== 'false') {
    resolved.COVER_BILLING_MOCK = false;
    resolved.COVER_DEV_SESSION = false;
  }

  if (env.VENDOR === 'odix') {
    resolved.COVER = false;
    resolved.COVER_AUTO_RENEW = false;
    resolved.COVER_BILLING_MOCK = false;
    resolved.COVER_DEV_SESSION = false;
    resolved.DEEPLINK = false;
    resolved.SWAP = true;
    resolved.AFFILIATE = false;
    resolved.ONRAMP = false;
  }

  return resolved;
};
