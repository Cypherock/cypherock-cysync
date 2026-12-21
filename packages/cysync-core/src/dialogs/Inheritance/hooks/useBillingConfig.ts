import { useEffect, useMemo, useState } from 'react';

import { constants, ServerErrorType } from '~/constants';
import {
  inheritanceBillingService,
  InheritanceBillingConfigResponse,
  parseServerDate,
} from '~/services';
import { AuthTokenConfig, toLoggableError } from '~/services/utils';
import logger from '~/utils/logger';

import { isBillingServerError } from './planBilling';

export interface IBillingConfig {
  pricePerYear: number;
  currency: string;
  minYears: number;
  maxYears: number;
  renewalAmount: number;
  isCardPaymentAvailable: boolean;
  isLoaded: boolean;
  // The server refused the token because it is not an owner login.
  isOwnerLoginRequired: boolean;
  extendsFrom?: number;
}

// Offline fallback only: the server config wins whenever it answers.
const fallbackConfig = {
  pricePerYear: constants.inheritance.billing.pricePerYear,
  currency: constants.inheritance.billing.currency,
  minYears: constants.inheritance.billing.minYears,
  maxYears: constants.inheritance.billing.maxYears,
};

export const useBillingConfig = (params: {
  authTokenConfig?: AuthTokenConfig;
  isEnabled: boolean;
}) => {
  const [serverConfig, setServerConfig] = useState<
    InheritanceBillingConfigResponse | undefined
  >();

  const [isOwnerLoginRequired, setIsOwnerLoginRequired] = useState(false);

  const hasToken = Boolean(params.authTokenConfig);

  useEffect(() => {
    if (!params.isEnabled || !params.authTokenConfig || serverConfig) {
      return undefined;
    }

    let isCancelled = false;

    inheritanceBillingService
      .getConfig({ authTokenConfig: params.authTokenConfig })
      .then(response => {
        if (isCancelled) return;

        if (response.result) {
          setServerConfig(response.result);
        } else if (
          isBillingServerError(response.error, ServerErrorType.BILLING_DISABLED)
        ) {
          setServerConfig({ enabled: false });
        } else if (
          isBillingServerError(
            response.error,
            ServerErrorType.BILLING_OWNER_ONLY,
          )
        ) {
          setIsOwnerLoginRequired(true);
        }
      })
      .catch(error => {
        // Paying stays disabled until the config has been read.
        logger.warn('Could not fetch billing config', toLoggableError(error));
      });

    return () => {
      isCancelled = true;
    };
  }, [params.isEnabled, hasToken]);

  return useMemo<IBillingConfig>(
    () => ({
      pricePerYear: serverConfig?.pricePerYear ?? fallbackConfig.pricePerYear,
      currency: serverConfig?.currency ?? fallbackConfig.currency,
      minYears: serverConfig?.minYears ?? fallbackConfig.minYears,
      maxYears: serverConfig?.maxYears ?? fallbackConfig.maxYears,
      renewalAmount:
        serverConfig?.renewalAmount ??
        serverConfig?.pricePerYear ??
        fallbackConfig.pricePerYear,
      isCardPaymentAvailable: serverConfig?.enabled !== false,
      isLoaded: serverConfig !== undefined,
      isOwnerLoginRequired,
      extendsFrom: parseServerDate(serverConfig?.extendsFrom),
    }),
    [serverConfig, isOwnerLoginRequired],
  );
};
