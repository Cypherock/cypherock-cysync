import { ICysyncEnv } from '@cypherock/cysync-interfaces';

import featureFlags from '../featureFlags';

export type FeatureFlags = typeof featureFlags;

type FeatureFlagEnv = Partial<
  Pick<ICysyncEnv, 'VENDOR' | 'CHANNEL' | 'IS_PRODUCTION'>
>;

// The channels whose builds ship cover auto-renewal: its own test channel and
// the pre-release channel.
const COVER_AUTO_RENEW_CHANNELS = ['inheritance-auto-renewal', 'pre'];

/**
 * Applies the vendor, channel and build overrides on top of the committed
 * feature flags.
 */
export const resolveFeatureFlags = (
  flags: FeatureFlags,
  env: FeatureFlagEnv,
): FeatureFlags => {
  const resolved = { ...flags };

  if (env.CHANNEL && COVER_AUTO_RENEW_CHANNELS.includes(env.CHANNEL)) {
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
