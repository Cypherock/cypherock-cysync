import { ServerError } from '@cypherock/cysync-core-constants';

import { inheritanceBillingMock, isInheritanceBillingMocked } from './mock';
import {
  billingAutoRenewResultSchema,
  billingConfigResultSchema,
  billingRedeemCouponResultSchema,
  billingSessionResultSchema,
  billingSessionStatusResultSchema,
  InheritanceBillingSetupPurpose,
} from './schema';

import {
  AuthTokenConfig,
  makeGetRequest,
  makePostRequest,
  runAndHandleServerErrors,
  ServerResponseWithError,
} from '../../utils';
import { inheritanceBaseUrl } from '../common';

export * from './schema';
export * from './utils';
export * from './url';
export * from './mockPlans';
export {
  BILLING_MOCK_SCENARIO_KEY,
  getInheritanceBillingMockScenario,
  inheritanceBillingMock,
  isInheritanceBillingMocked,
} from './mock';
export type { IInheritanceBillingMockScenario } from './mock';

const baseUrl = `${inheritanceBaseUrl}/billing`;

const run = async <T>(
  request: () => Promise<T>,
  mock: () => Promise<T>,
): Promise<ServerResponseWithError<T>> => {
  if (!isInheritanceBillingMocked()) return runAndHandleServerErrors(request);

  try {
    return { result: await mock() };
  } catch (error) {
    if ((error as any)?.isServerError) return { error: error as ServerError };
    throw error;
  }
};

const sessionUrl = (sessionId: string) =>
  `${baseUrl}/checkout/${encodeURIComponent(sessionId)}`;

const getConfig = async (params: { authTokenConfig: AuthTokenConfig }) =>
  run(
    () =>
      makeGetRequest(
        billingConfigResultSchema,
        `${baseUrl}/config`,
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.getConfig(),
  );

const createCheckout = async (params: {
  years: number;
  autoRenew: boolean;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makePostRequest(
        billingSessionResultSchema,
        `${baseUrl}/checkout`,
        { years: params.years, autoRenew: params.autoRenew },
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.createCheckout(params),
  );

const createSetup = async (params: {
  purpose: InheritanceBillingSetupPurpose;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makePostRequest(
        billingSessionResultSchema,
        `${baseUrl}/setup`,
        { purpose: params.purpose },
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.createSetup(params),
  );

const addYears = async (params: {
  years: number;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makePostRequest(
        billingSessionResultSchema,
        `${baseUrl}/add-years`,
        { years: params.years },
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.addYears(params),
  );

const getSessionStatus = async (params: {
  sessionId: string;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makeGetRequest(
        billingSessionStatusResultSchema,
        sessionUrl(params.sessionId),
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.getSessionStatus(params),
  );

const cancelSession = async (params: {
  sessionId: string;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makePostRequest(
        billingSessionStatusResultSchema,
        `${sessionUrl(params.sessionId)}/cancel`,
        {},
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.cancelSession(params),
  );

const setAutoRenew = async (params: {
  enabled: boolean;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makePostRequest(
        billingAutoRenewResultSchema,
        `${baseUrl}/auto-renew`,
        { enabled: params.enabled },
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.setAutoRenew(params),
  );

const redeemCoupon = async (params: {
  coupon: string;
  authTokenConfig: AuthTokenConfig;
}) =>
  run(
    () =>
      makePostRequest(
        billingRedeemCouponResultSchema,
        `${baseUrl}/redeem-coupon`,
        { coupon: params.coupon },
        params.authTokenConfig,
      ),
    () => inheritanceBillingMock.redeemCoupon(),
  );

export const inheritanceBillingService = {
  getConfig,
  createCheckout,
  createSetup,
  addYears,
  getSessionStatus,
  cancelSession,
  setAutoRenew,
  redeemCoupon,
};
