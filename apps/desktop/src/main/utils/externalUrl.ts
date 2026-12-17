const ALLOWED_EXTERNAL_PROTOCOLS = ['https:', 'mailto:'];

// Links leave the app through the system handler, so only web pages over TLS
// and mail links are passed on. Everything else (file:, custom schemes,
// plain http) is dropped.
export const isAllowedExternalUrl = (url?: string) => {
  if (!url) return false;

  try {
    const parsed = new URL(url);
    if (!ALLOWED_EXTERNAL_PROTOCOLS.includes(parsed.protocol)) return false;

    return parsed.protocol === 'mailto:' || Boolean(parsed.hostname);
  } catch (error) {
    return false;
  }
};
