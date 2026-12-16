import { inheritanceBillingMock } from './mock';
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
} from '../../utils';
import { inheritanceBaseUrl } from '../common';

export * from './schema';
export * from './utils';

const baseUrl = `${inheritanceBaseUrl}/billing`;

export const isInheritanceBillingMocked = () =>
  Boolean(window.cysyncFeatureFlags?.COVER_BILLING_MOCK);

const getConfig = async (params: { authTokenConfig: AuthTokenConfig }) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.getConfig()
      : makeGetRequest(
          billingConfigResultSchema,
          `${baseUrl}/config`,
          params.authTokenConfig,
        ),
  );

const createCheckout = async (params: {
  years: number;
  autoRenew: boolean;
  authTokenConfig: AuthTokenConfig;
}) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.createCheckout(params)
      : makePostRequest(
          billingSessionResultSchema,
          `${baseUrl}/checkout`,
          { years: params.years, autoRenew: params.autoRenew },
          params.authTokenConfig,
        ),
  );

const createSetup = async (params: {
  purpose: InheritanceBillingSetupPurpose;
  authTokenConfig: AuthTokenConfig;
}) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.createSetup(params)
      : makePostRequest(
          billingSessionResultSchema,
          `${baseUrl}/setup`,
          { purpose: params.purpose },
          params.authTokenConfig,
        ),
  );

const addYears = async (params: {
  years: number;
  authTokenConfig: AuthTokenConfig;
}) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.addYears(params)
      : makePostRequest(
          billingSessionResultSchema,
          `${baseUrl}/add-years`,
          { years: params.years },
          params.authTokenConfig,
        ),
  );

const getSessionStatus = async (params: {
  sessionId: string;
  authTokenConfig: AuthTokenConfig;
}) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.getSessionStatus(params)
      : makeGetRequest(
          billingSessionStatusResultSchema,
          `${baseUrl}/checkout/${encodeURIComponent(params.sessionId)}`,
          params.authTokenConfig,
        ),
  );

const setAutoRenew = async (params: {
  enabled: boolean;
  authTokenConfig: AuthTokenConfig;
}) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.setAutoRenew(params)
      : makePostRequest(
          billingAutoRenewResultSchema,
          `${baseUrl}/auto-renew`,
          { enabled: params.enabled },
          params.authTokenConfig,
        ),
  );

const redeemCoupon = async (params: {
  coupon: string;
  authTokenConfig: AuthTokenConfig;
}) =>
  runAndHandleServerErrors(() =>
    isInheritanceBillingMocked()
      ? inheritanceBillingMock.redeemCoupon()
      : makePostRequest(
          billingRedeemCouponResultSchema,
          `${baseUrl}/redeem-coupon`,
          { coupon: params.coupon },
          params.authTokenConfig,
        ),
  );

export const inheritanceBillingService = {
  getConfig,
  createCheckout,
  createSetup,
  addYears,
  getSessionStatus,
  setAutoRenew,
  redeemCoupon,
};
