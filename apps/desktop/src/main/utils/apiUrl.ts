const hasProtocol = (url: string | undefined, protocols: string[]) => {
  if (!url) return false;

  try {
    return protocols.includes(new URL(url).protocol);
  } catch (error) {
    return false;
  }
};

/**
 * Decides which API address the app talks to.
 *
 * - The address baked into the build is used as is. A packaged build refuses
 *   one that is not https.
 * - `API_CYPHEROCK` from the environment replaces it only where that cannot
 *   redirect a user's app: when running from source, or in a packaged debug
 *   build (the `dev` style channels). Builds for `latest`, `pre` and the beta
 *   channels (`BUILD_TYPE` production) ignore it.
 * - Plain http is accepted only when running from source.
 */
export const resolveApiUrl = (params: {
  builtIn: string;
  external?: string;
  isPackaged: boolean;
  buildType: string;
}) => {
  const { builtIn, external, isPackaged, buildType } = params;
  const allowedProtocols = isPackaged ? ['https:'] : ['https:', 'http:'];

  if (!hasProtocol(builtIn, allowedProtocols)) {
    throw new Error('Invalid API_CYPHEROCK in json config');
  }

  const isOverrideAllowed = !isPackaged || buildType !== 'production';

  if (isOverrideAllowed && hasProtocol(external, allowedProtocols)) {
    return external as string;
  }

  return builtIn;
};
