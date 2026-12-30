import { ServerError, ServerErrorType } from '@cypherock/cysync-core-constants';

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
// Development only: the flag is off in every shipped build.

export const isInheritanceBillingMocked = () =>
  Boolean(window.cysyncFeatureFlags?.COVER_BILLING_MOCK) &&
  window.cysyncEnv?.IS_PRODUCTION === 'false';

export const BILLING_MOCK_SCENARIO_KEY = 'coverBillingMockScenario';

// Read from localStorage on every call, e.g.
// localStorage.setItem('coverBillingMockScenario', '{"billingDisabled":true}')
export interface IInheritanceBillingMockScenario {
  skipBrowser?: boolean;
  billingDisabled?: boolean;
  refuseCheckout?: boolean;
  paidWithoutCard?: boolean;
  cardCountryRefused?: boolean;
  pollsBeforePaid?: number;
  autoRenewError?: 1032 | 1034 | 1037;
  plans?: 'all' | 'withoutSilver' | 'none';
}

export const getInheritanceBillingMockScenario =
  (): IInheritanceBillingMockScenario => {
    try {
      return JSON.parse(
        window.localStorage.getItem(BILLING_MOCK_SCENARIO_KEY) ?? '{}',
      );
    } catch (error) {
      return {};
    }
  };

const PRICE_PER_YEAR = 14900;
const CURRENCY = 'usd';
const DEFAULT_POLLS_BEFORE_PAID = 3;
const SESSION_TTL_MS = 30 * 60 * 1000;
const MOCK_URL = 'https://www.cypherock.com/product/cypherock-cover/';
const MOCK_CARD = { brand: 'visa', last4: '4242' };

const autoRenewErrorMap = {
  1032: ServerErrorType.BILLING_CARD_REQUIRED,
  1034: ServerErrorType.BILLING_NO_ACTIVE_PLAN,
  1037: ServerErrorType.BILLING_CARD_NOT_SUPPORTED,
} as const;

type MockSessionKind = 'purchase' | 'addYears' | 'setup';

interface IMockSession {
  kind: MockSessionKind;
  years: number;
  autoRenew?: boolean;
  keepsCard: boolean;
  polls: number;
  expiresAt: string;
  isApplied: boolean;
  isCancelled: boolean;
}

const sessions: Record<string, IMockSession | undefined> = {};
let sessionCounter = 0;

let activationDate: number | undefined;
let expiryDate: number | undefined;
let card: { brand: string; last4: string } | undefined;
let autoRenew = false;

const delay = (ms: number) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms);
  });

const toIso = (timestamp?: number) =>
  timestamp ? new Date(timestamp).toISOString() : null;

const isPlanUsable = () => Boolean(expiryDate && expiryDate > Date.now());

// Points the mock at the plan a screen is about to act on.
const seed = (state: {
  activationDate?: number;
  expiryDate?: number;
  card?: { brand: string; last4: string };
  autoRenew?: boolean;
}) => {
  activationDate = state.activationDate;
  expiryDate = state.expiryDate;
  card = state.card;
  autoRenew = Boolean(state.autoRenew);
};

const assertBillingEnabled = () => {
  const scenario = getInheritanceBillingMockScenario();
  if (scenario.billingDisabled || scenario.refuseCheckout) {
    throw new ServerError(ServerErrorType.BILLING_DISABLED);
  }
};

const createSession = (
  session: Omit<
    IMockSession,
    'polls' | 'expiresAt' | 'isApplied' | 'isCancelled'
  >,
): InheritanceBillingSessionResponse => {
  assertBillingEnabled();

  sessionCounter += 1;
  const sessionId = `mock_session_${sessionCounter}`;
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  sessions[sessionId] = {
    ...session,
    polls: 0,
    expiresAt,
    isApplied: false,
    isCancelled: false,
  };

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
  const isOn = autoRenew && Boolean(card);

  return {
    status: isOn ? 'active' : 'autoRenewOff',
    autoRenew: isOn,
    nextChargeAt: isOn ? toIso(expiryDate) : null,
    amount: PRICE_PER_YEAR,
    currency: CURRENCY,
    card: card ?? null,
    graceEndsAt: null,
    expiryDate: toIso(expiryDate),
  };
};

const getConfig = async (): Promise<InheritanceBillingConfigResponse> => {
  await delay(200);

  if (getInheritanceBillingMockScenario().billingDisabled) {
    return { enabled: false };
  }

  return {
    enabled: true,
    pricePerYear: PRICE_PER_YEAR,
    renewalAmount: PRICE_PER_YEAR,
    currency: CURRENCY,
    minYears: 1,
    maxYears: 5,
    graceDays: 21,
    extendsFrom: isPlanUsable() ? toIso(expiryDate) : null,
  };
};

const createCheckout = async (params: {
  years: number;
  autoRenew: boolean;
}): Promise<InheritanceBillingSessionResponse> => {
  await delay(400);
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
  await delay(400);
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
  await delay(400);
  return createSession({
    kind: 'addYears',
    years: params.years,
    keepsCard: false,
  });
};

const applySession = (session: IMockSession) => {
  const scenario = getInheritanceBillingMockScenario();
  const now = Date.now();

  if (session.kind !== 'setup') {
    const base = isPlanUsable() && expiryDate ? expiryDate : now;
    if (!isPlanUsable()) activationDate = now;
    expiryDate = addYearsToTimestamp(base, session.years);
  }

  if (session.keepsCard) card = MOCK_CARD;
  if (session.autoRenew !== undefined) {
    autoRenew = session.autoRenew && !scenario.cardCountryRefused;
  }

  // eslint-disable-next-line no-param-reassign
  session.isApplied = true;
};

const buildStatus = (
  sessionId: string,
  session: IMockSession,
): InheritanceBillingSessionStatusResponse => {
  const scenario = getInheritanceBillingMockScenario();
  const base = { sessionId, kind: session.kind, expiresAt: session.expiresAt };

  if (session.isCancelled) return { ...base, status: 'expired' };
  if (!session.isApplied) return { ...base, status: 'pending' };

  return {
    ...base,
    status: 'paid',
    expiryDate: toIso(expiryDate),
    activationDate: toIso(activationDate),
    payment: {
      amount: PRICE_PER_YEAR * session.years,
      currency: CURRENCY,
      years: session.years,
      paidAt: new Date().toISOString(),
      card: scenario.paidWithoutCard ? null : MOCK_CARD,
    },
    reason:
      scenario.cardCountryRefused && session.autoRenew
        ? 'cardCountryNotSupported'
        : null,
    billing: buildBilling(),
  };
};

const getSessionStatus = async (params: {
  sessionId: string;
}): Promise<InheritanceBillingSessionStatusResponse> => {
  await delay(200);
  const session = sessions[params.sessionId];
  if (!session)
    throw new ServerError(ServerErrorType.BILLING_SESSION_NOT_FOUND);

  session.polls += 1;
  const pollsBeforePaid =
    getInheritanceBillingMockScenario().pollsBeforePaid ??
    DEFAULT_POLLS_BEFORE_PAID;

  if (
    !session.isApplied &&
    !session.isCancelled &&
    session.polls >= pollsBeforePaid
  ) {
    applySession(session);
  }

  return buildStatus(params.sessionId, session);
};

const cancelSession = async (params: {
  sessionId: string;
}): Promise<InheritanceBillingSessionStatusResponse> => {
  await delay(200);
  const session = sessions[params.sessionId];
  if (!session)
    throw new ServerError(ServerErrorType.BILLING_SESSION_NOT_FOUND);

  if (!session.isApplied) session.isCancelled = true;

  return buildStatus(params.sessionId, session);
};

const setAutoRenew = async (params: {
  enabled: boolean;
}): Promise<InheritanceBillingAutoRenewResponse> => {
  await delay(400);

  if (params.enabled) {
    const { autoRenewError } = getInheritanceBillingMockScenario();
    if (autoRenewError) {
      throw new ServerError(autoRenewErrorMap[autoRenewError]);
    }
    if (!card) throw new ServerError(ServerErrorType.BILLING_CARD_REQUIRED);
  }

  autoRenew = params.enabled;
  return { billing: buildBilling() };
};

const redeemCoupon =
  async (): Promise<InheritanceBillingRedeemCouponResponse> => {
    await delay(400);
    const now = Date.now();
    expiryDate = addYearsToTimestamp(
      isPlanUsable() && expiryDate ? expiryDate : now,
      1,
    );
    return { expiryDate: toIso(expiryDate), billing: buildBilling() };
  };

// Stand-ins for the coupon calls of the purchase flow, used only by the
// dev-only mock checkout entry. Codes starting with 0000 are invalid and
// codes starting with 1111 belong to another plan.
const checkCoupon = async (coupon: string) => {
  await delay(400);
  if (coupon.startsWith('0000')) {
    throw new ServerError(ServerErrorType.INVALID_COUPON);
  }

  return {
    duration: '2 years',
    planType: coupon.startsWith('1111') ? 'SILVER' : 'GOLD',
    expiryDate: new Date(addYearsToTimestamp(Date.now(), 2)).toISOString(),
  };
};

const activateCoupon = async () => {
  await delay(400);
  activationDate = Date.now();
  expiryDate = addYearsToTimestamp(activationDate, 2);
  card = undefined;
  autoRenew = false;

  return { purchasedAt: activationDate, expireAt: expiryDate };
};

export const inheritanceBillingMock = {
  seed,
  getConfig,
  createCheckout,
  createSetup,
  addYears,
  getSessionStatus,
  cancelSession,
  setAutoRenew,
  redeemCoupon,
  checkCoupon,
  activateCoupon,
};
