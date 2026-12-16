import type {
  InheritanceBillingAutoRenewResponse,
  InheritanceBillingConfigResponse,
  InheritanceBillingRedeemCouponResponse,
  InheritanceBillingResponse,
  InheritanceBillingSessionResponse,
  InheritanceBillingSessionStatusResponse,
  InheritanceBillingSetupPurpose,
} from './schema';
import { addYearsToTimestamp } from './utils';

// In-memory stand-in for the billing API, switched on with COVER_BILLING_MOCK.
// A session reports `pending` for the first polls and `paid` after.

const PRICE_PER_YEAR = 14900;
const CURRENCY = 'usd';
const POLLS_BEFORE_PAID = 3;
const SESSION_TTL_MS = 30 * 60 * 1000;
const MOCK_URL = 'https://www.cypherock.com/product/cypherock-cover/';
const MOCK_CARD = { brand: 'visa', last4: '4242' };

type MockSessionKind = 'purchase' | 'addYears' | 'setup';

interface IMockSession {
  kind: MockSessionKind;
  years: number;
  autoRenew?: boolean;
  keepsCard: boolean;
  polls: number;
  expiresAt: string;
}

const sessions: Record<string, IMockSession | undefined> = {};
let sessionCounter = 0;

let expiryDate: number | undefined;
let hasCard = false;
let autoRenew = false;

const delay = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

const toIso = (timestamp?: number) =>
  timestamp ? new Date(timestamp).toISOString() : null;

const createSession = (
  session: Omit<IMockSession, 'polls' | 'expiresAt'>,
): InheritanceBillingSessionResponse => {
  sessionCounter += 1;
  const sessionId = `mock_session_${sessionCounter}`;
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  sessions[sessionId] = { ...session, polls: 0, expiresAt };

  return {
    sessionId,
    url: MOCK_URL,
    expiresAt,
    ...(session.kind === 'setup'
      ? {}
      : {
          amount: PRICE_PER_YEAR * session.years,
          currency: CURRENCY,
          years: session.years,
        }),
  };
};

const buildBilling = (): InheritanceBillingResponse => {
  const isOn = autoRenew && hasCard;

  return {
    status: isOn ? 'active' : 'autoRenewOff',
    autoRenew: isOn,
    nextChargeAt: isOn ? toIso(expiryDate) : null,
    amount: PRICE_PER_YEAR,
    currency: CURRENCY,
    card: hasCard ? MOCK_CARD : null,
    graceEndsAt: null,
    expiryDate: toIso(expiryDate),
  };
};

const getConfig = async (): Promise<InheritanceBillingConfigResponse> => {
  await delay(300);
  return {
    enabled: true,
    pricePerYear: PRICE_PER_YEAR,
    renewalAmount: PRICE_PER_YEAR,
    currency: CURRENCY,
    minYears: 1,
    maxYears: 5,
    graceDays: 21,
  };
};

const createCheckout = async (params: {
  years: number;
  autoRenew: boolean;
}): Promise<InheritanceBillingSessionResponse> => {
  await delay(500);
  return createSession({
    kind: 'purchase',
    years: params.years,
    autoRenew: params.autoRenew,
    keepsCard: params.autoRenew,
  });
};

const createSetup = async (params: {
  purpose: InheritanceBillingSetupPurpose;
}): Promise<InheritanceBillingSessionResponse> => {
  await delay(500);
  return createSession({
    kind: 'setup',
    years: 0,
    autoRenew: params.purpose === 'enableAutoRenew' ? true : undefined,
    keepsCard: true,
  });
};

const addYears = async (params: {
  years: number;
}): Promise<InheritanceBillingSessionResponse> => {
  await delay(500);
  return createSession({
    kind: 'addYears',
    years: params.years,
    keepsCard: false,
  });
};

const getSessionStatus = async (params: {
  sessionId: string;
}): Promise<InheritanceBillingSessionStatusResponse> => {
  await delay(300);
  const session = sessions[params.sessionId];
  if (!session) return { status: 'expired' };

  session.polls += 1;
  if (session.polls < POLLS_BEFORE_PAID) {
    return {
      status: 'pending',
      kind: session.kind,
      expiresAt: session.expiresAt,
    };
  }

  if (session.polls === POLLS_BEFORE_PAID) {
    const now = Date.now();
    const isUsable = Boolean(expiryDate && expiryDate > now);

    if (session.kind !== 'setup') {
      expiryDate = addYearsToTimestamp(
        isUsable && expiryDate ? expiryDate : now,
        session.years,
      );
    } else if (!expiryDate) {
      expiryDate = addYearsToTimestamp(now, 1);
    }

    if (session.keepsCard) hasCard = true;
    if (session.autoRenew !== undefined) autoRenew = session.autoRenew;
  }

  return {
    status: 'paid',
    kind: session.kind,
    expiresAt: session.expiresAt,
    expiryDate: toIso(expiryDate),
    reason: null,
    billing: buildBilling(),
  };
};

const setAutoRenew = async (params: {
  enabled: boolean;
}): Promise<InheritanceBillingAutoRenewResponse> => {
  await delay(500);
  autoRenew = params.enabled;
  // The mock cannot refuse with BILLING_CARD_REQUIRED, so it grants a card.
  if (params.enabled) hasCard = true;
  return { billing: buildBilling() };
};

const redeemCoupon =
  async (): Promise<InheritanceBillingRedeemCouponResponse> => {
    await delay(500);
    const now = Date.now();
    expiryDate = addYearsToTimestamp(
      expiryDate && expiryDate > now ? expiryDate : now,
      1,
    );
    return { expiryDate: toIso(expiryDate), billing: buildBilling() };
  };

export const inheritanceBillingMock = {
  getConfig,
  createCheckout,
  createSetup,
  addYears,
  getSessionStatus,
  setAutoRenew,
  redeemCoupon,
};
