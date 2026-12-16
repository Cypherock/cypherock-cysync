import { useCallback, useEffect, useRef, useState } from 'react';

import { constants } from '~/constants';
import {
  inheritanceBillingService,
  InheritanceBillingSessionResponse,
  InheritanceBillingSessionStatusResponse,
  parseServerDate,
} from '~/services';
import { AuthTokenConfig, ServerResponseWithError } from '~/services/utils';
import logger from '~/utils/logger';

export const BillingSessionStateMap = {
  idle: 'idle',
  creating: 'creating',
  waiting: 'waiting',
  paid: 'paid',
  expired: 'expired',
  cancelled: 'cancelled',
} as const;

export type BillingSessionState =
  (typeof BillingSessionStateMap)[keyof typeof BillingSessionStateMap];

export type BillingSessionCreator = (
  authTokenConfig: AuthTokenConfig,
) => Promise<ServerResponseWithError<InheritanceBillingSessionResponse>>;

export interface IUseBillingSessionParams {
  authTokenConfig?: AuthTokenConfig;
  onError: (error?: any) => void;
  onPaid?: (
    result: InheritanceBillingSessionStatusResponse,
    session: InheritanceBillingSessionResponse,
  ) => void | Promise<void>;
}

const openInBrowser = (url: string) => {
  window.open(url, '_blank');
};

export const useBillingSession = (params: IUseBillingSessionParams) => {
  const [state, setState] = useState<BillingSessionState>(
    BillingSessionStateMap.idle,
  );
  const [result, setResult] = useState<
    InheritanceBillingSessionStatusResponse | undefined
  >();

  const [activeSession, setActiveSession] = useState<
    InheritanceBillingSessionResponse | undefined
  >();

  const sessionRef = useRef<InheritanceBillingSessionResponse | undefined>();
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>();
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const stopPolling = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  const poll = useCallback(async () => {
    const session = sessionRef.current;
    const { authTokenConfig, onPaid, onError } = paramsRef.current;
    if (!session || !authTokenConfig) return;

    const scheduleNext = () => {
      if (sessionRef.current?.sessionId !== session.sessionId) return;
      timerRef.current = setTimeout(
        poll,
        constants.inheritance.billing.statusPollIntervalMs,
      );
    };

    let response:
      | ServerResponseWithError<InheritanceBillingSessionStatusResponse>
      | undefined;

    try {
      response = await inheritanceBillingService.getSessionStatus({
        sessionId: session.sessionId,
        authTokenConfig,
      });
    } catch (error) {
      // Network hiccups must not end the wait; the next poll retries.
      logger.warn('Billing session status check failed');
      logger.warn(error);
    }

    if (sessionRef.current?.sessionId !== session.sessionId) return;

    if (!response?.result || response.result.status === 'pending') {
      // A declined card keeps the session pending, so its expiry ends the wait.
      const expiresAt = parseServerDate(
        response?.result?.expiresAt ?? session.expiresAt,
      );

      if (expiresAt && Date.now() >= expiresAt) {
        sessionRef.current = undefined;
        setState(BillingSessionStateMap.expired);
        return;
      }

      scheduleNext();
      return;
    }

    const status = response.result;
    sessionRef.current = undefined;

    if (status.status === 'paid') {
      try {
        await onPaid?.(status, session);
      } catch (error) {
        setState(BillingSessionStateMap.idle);
        onError(error);
        return;
      }
      setResult(status);
      setState(BillingSessionStateMap.paid);
      return;
    }

    // `failed` is not produced for cards; the contract says to treat it like
    // `expired`.
    setState(BillingSessionStateMap.expired);
  }, []);

  const start = useCallback(
    async (createSession: BillingSessionCreator) => {
      const { authTokenConfig, onError } = paramsRef.current;
      if (!authTokenConfig) return false;

      stopPolling();
      sessionRef.current = undefined;
      setResult(undefined);
      setState(BillingSessionStateMap.creating);

      try {
        const response = await createSession(authTokenConfig);
        if (response.error) throw response.error;

        sessionRef.current = response.result;
        setActiveSession(response.result);
        openInBrowser(response.result.url);
        setState(BillingSessionStateMap.waiting);
        timerRef.current = setTimeout(
          poll,
          constants.inheritance.billing.statusPollIntervalMs,
        );
        return true;
      } catch (error) {
        setState(BillingSessionStateMap.idle);
        onError(error);
        return false;
      }
    },
    [poll, stopPolling],
  );

  const reopen = useCallback(() => {
    if (sessionRef.current) openInBrowser(sessionRef.current.url);
  }, []);

  const cancel = useCallback(() => {
    stopPolling();
    sessionRef.current = undefined;
    setState(BillingSessionStateMap.cancelled);
  }, [stopPolling]);

  const reset = useCallback(() => {
    stopPolling();
    sessionRef.current = undefined;
    setResult(undefined);
    setState(BillingSessionStateMap.idle);
  }, [stopPolling]);

  useEffect(
    () => () => {
      stopPolling();
      sessionRef.current = undefined;
    },
    [stopPolling],
  );

  return {
    state,
    result,
    session: activeSession,
    start,
    reopen,
    cancel,
    reset,
  };
};
