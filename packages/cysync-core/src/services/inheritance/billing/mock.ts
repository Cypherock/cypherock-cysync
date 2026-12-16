import type {
  InheritanceBillingAutoRenewResponse,
  InheritanceBillingConfigResponse,
  InheritanceBillingResponse,
  InheritanceBillingSessionResponse,
  InheritanceBillingSessionStatusResponse,
} from './schema';
import { addYearsToTimestamp } from './utils';

// In-memory stand-in for the billing API, used while the server does not
// exist. A session reports `pending` for the first polls and `paid` after.

const PRICE_PER_YEAR = 14900;
const CURRENCY = 'USD';
const POLLS_BEFORE_PAID = 3;
const MOCK_URL = 'https://www.cypherock.com/product/cypherock-cover/';
const MOCK_CARD = { brand: 'visa', last4: '4242' };

interface IMockSession {
  type: 'checkout' | 'setup' | 'addYears';
  years: number;
  autoRenew: boolean;
  polls: number;
}

const sessions: Record<string, IMockSession | undefined> = {};
let sessionCounter = 0;

let expiryDate: number | undefined;
let billing: InheritanceBillingResponse | undefined;

const delay = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

const createSession = (session: Omit<IMockSession, 'polls'>) => {
  sessionCounter += 1;
  const sessionId = `mock_session_${sessionCounter}`;
  sessions[sessionId] = { ...session, polls: 0 };
  return { sessionId, url: MOCK_URL };
};

const buildBilling = (autoRenew: boolean): InheritanceBillingResponse => ({
  status: autoRenew ? 'active' : 'autoRenewOff',
  autoRenew,
  nextChargeAt:
    autoRenew && expiryDate ? new Date(expiryDate).toISOString() : undefined,
  amount: PRICE_PER_YEAR,
  currency: CURRENCY,
  card: MOCK_CARD,
  expiryDate: expiryDate ? new Date(expiryDate).toISOString() : undefined,
});

const getConfig = async (): Promise<InheritanceBillingConfigResponse> => {
  await delay(300);
  return {
    pricePerYear: PRICE_PER_YEAR,
    currency: CURRENCY,
    minYears: 1,
    maxYears: 5,
  };
};

const createCheckout = async (params: {
  years: number;
  autoRenew: boolean;
}): Promise<InheritanceBillingSessionResponse> => {
  await delay(500);
  return createSession({ type: 'checkout', ...params });
};

const createSetup = async (): Promise<InheritanceBillingSessionResponse> => {
  await delay(500);
  return createSession({ type: 'setup', years: 0, autoRenew: true });
};

const addYears = async (params: {
  years: number;
}): Promise<InheritanceBillingSessionResponse> => {
  await delay(500);
  return createSession({
    type: 'addYears',
    years: params.years,
    autoRenew: billing?.autoRenew ?? false,
  });
};

const getSessionStatus = async (params: {
  sessionId: string;
}): Promise<InheritanceBillingSessionStatusResponse> => {
  await delay(300);
  const session = sessions[params.sessionId];
  if (!session) return { status: 'expired' };

  session.polls += 1;
  if (session.polls < POLLS_BEFORE_PAID) return { status: 'pending' };

  if (session.polls === POLLS_BEFORE_PAID) {
    const now = Date.now();
    if (session.type === 'checkout') {
      expiryDate = addYearsToTimestamp(now, session.years);
    } else if (session.type === 'addYears') {
      expiryDate = addYearsToTimestamp(expiryDate ?? now, session.years);
    } else {
      expiryDate = expiryDate ?? addYearsToTimestamp(now, 1);
    }
    billing = buildBilling(session.autoRenew);
  }

  return {
    status: 'paid',
    billing,
    expiryDate: expiryDate ? new Date(expiryDate).toISOString() : undefined,
    payment:
      session.type === 'setup'
        ? { amount: 0, currency: CURRENCY, card: MOCK_CARD }
        : {
            amount: PRICE_PER_YEAR * session.years,
            currency: CURRENCY,
            card: MOCK_CARD,
          },
  };
};

const setAutoRenew = async (params: {
  enabled: boolean;
}): Promise<InheritanceBillingAutoRenewResponse> => {
  await delay(500);
  billing = buildBilling(params.enabled);
  return { billing };
};

const getBilling = () => billing;

export const inheritanceBillingMock = {
  getConfig,
  createCheckout,
  createSetup,
  addYears,
  getSessionStatus,
  setAutoRenew,
  getBilling,
};
