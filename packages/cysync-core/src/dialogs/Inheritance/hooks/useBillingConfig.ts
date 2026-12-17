import { useEffect, useMemo, useState } from 'react';

import { constants } from '~/constants';
import {
  inheritanceBillingService,
  InheritanceBillingConfigResponse,
  parseServerDate,
} from '~/services';
import { AuthTokenConfig } from '~/services/utils';
import logger from '~/utils/logger';

export interface IBillingConfig {
  pricePerYear: number;
  currency: string;
  minYears: number;
  maxYears: number;
  renewalAmount: number;
  isCardPaymentAvailable: boolean;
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

  const hasToken = Boolean(params.authTokenConfig);

  useEffect(() => {
    if (!params.isEnabled || !params.authTokenConfig || serverConfig) {
      return undefined;
    }

    let isCancelled = false;

    inheritanceBillingService
      .getConfig({ authTokenConfig: params.authTokenConfig })
      .then(response => {
        if (!isCancelled && response.result) setServerConfig(response.result);
      })
      .catch(error => {
        // The fallback price keeps checkout usable until the server answers.
        logger.warn('Could not fetch billing config');
        logger.warn(error);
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
      extendsFrom: parseServerDate(serverConfig?.extendsFrom),
    }),
    [serverConfig],
  );
};
