import { ServerErrorType } from '@cypherock/cysync-core-constants';

import { ILangState } from '~/store';

import { createErrorHandlingDetailsGenerator } from './helpers';
import { ErrorHandlingDetails, ErrorIconNameMap } from './types';

const generateErrorHandlingDetails = createErrorHandlingDetailsGenerator(
  ErrorIconNameMap.default,
);

export const getServerErrorHandlingDetails = (
  _lang: ILangState,
  errorCode: ServerErrorType,
) => {
  const serverErrorHandlingDetailsMap: Record<
    ServerErrorType,
    ErrorHandlingDetails | undefined
  > = {
    [ServerErrorType.UNKNOWN_ERROR]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.CONNOT_CONNECT]: generateErrorHandlingDetails.retry(),

    [ServerErrorType.OTP_VERIFICATION_FAILED]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.LOGIN_FAILED]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.SIGNATURE_VERIFICATION_FAILED]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.INVALID_REQUEST]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.UNAUTHORIZED_ACCESS]:
      generateErrorHandlingDetails.report(),
    [ServerErrorType.RESOURCE_NOT_FOUND]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.INTERNAL_SERVER_ERROR]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.REQUEST_TIMEOUT]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.OTP_EXPIRED]: generateErrorHandlingDetails.retry(),
    [ServerErrorType.PAYLOAD_VALIDATION_ERROR]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MAX_RETRIES_EXCEEDED]:
      generateErrorHandlingDetails.report(),
    [ServerErrorType.ACCOUNT_LOCKED]: generateErrorHandlingDetails.report(),
    [ServerErrorType.SERVICE_UNAVAILABLE]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.REQUEST_CONFLICT]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.VALIDATION_ERROR]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MISSING_WALLET]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MISSING_USER]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MISSING_NOMINEE]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MISSING_EXECUTOR]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MISSING_SESSION]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.INVALID_COUPON]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.INVALID_SESSION]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.INVALID_DEVICE]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.INVALID_PRIVATE_KEY]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.ACTIVE_PLAN_FOUND]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.OTP_RESEND_LIMIT]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.DUPLICATE_EMAIL]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.BILLING_DISABLED]: generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_PLAN_NOT_ELIGIBLE]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_INVALID_YEARS]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_CARD_REQUIRED]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_SESSION_NOT_FOUND]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_NO_ACTIVE_PLAN]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_PROVIDER_ERROR]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.BILLING_CARD_NOT_SUPPORTED]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_PLAN_ALREADY_ACTIVE]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_OWNER_ONLY]: generateErrorHandlingDetails.retry(),
    [ServerErrorType.COUPON_EXPIRED]: generateErrorHandlingDetails.retry(),
    [ServerErrorType.BILLING_CHECKOUT_IN_PROGRESS]:
      generateErrorHandlingDetails.retry(),
    [ServerErrorType.TOO_MANY_REQUESTS]: generateErrorHandlingDetails.retry(),
    [ServerErrorType.MAX_DAILY_USER_REGISTRATIONS_EXCEEDED]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.MAX_PARTIES_PER_USER_EXCEEDED]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.USER_NOT_ELIGIBLE_FOR_PARTY_CREATION]:
      generateErrorHandlingDetails.retryWithReport(),
    [ServerErrorType.TRANSACTION_BROADCAST_FAILED]:
      generateErrorHandlingDetails.retryWithReport(),
  };

  return serverErrorHandlingDetailsMap[errorCode];
};
