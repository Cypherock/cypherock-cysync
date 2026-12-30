const CHECKOUT_HOSTS = ['checkout.stripe.com'];
const MOCK_CHECKOUT_HOSTS = ['www.cypherock.com'];

// The payment page address comes from the server and is handed to the system
// browser, so only the payment provider's hosted checkout over TLS is opened.
export const isAllowedBillingUrl = (
  url?: string | null,
  options?: { isMocked?: boolean },
) => {
  if (!url) return false;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;

    const hosts = options?.isMocked
      ? [...CHECKOUT_HOSTS, ...MOCK_CHECKOUT_HOSTS]
      : CHECKOUT_HOSTS;

    return hosts.includes(parsed.hostname.toLowerCase());
  } catch (error) {
    return false;
  }
};
