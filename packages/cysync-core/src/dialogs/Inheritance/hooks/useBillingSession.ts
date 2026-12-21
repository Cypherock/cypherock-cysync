import { useCallback, useEffect, useRef, useState } from 'react';

import { constants, ServerErrorType } from '~/constants';
import {
  getInheritanceBillingMockScenario,
  inheritanceBillingService,
  InheritanceBillingSessionResponse,
  InheritanceBillingSessionStatusResponse,
  isAllowedBillingUrl,
  isInheritanceBillingMocked,
  parseServerDate,
} from '~/services';
import {
  AuthTokenConfig,
  ServerResponseWithError,
  toLoggableError,
} from '~/services/utils';
import logger from '~/utils/logger';

import { isBillingServerError } from './planBilling';

export const BillingSessionStateMap = {
  idle: 'idle',
  creating: 'creating',
  waiting: 'waiting',
  paid: 'paid',
  expired: 'expired',
  cancelled: 'cancelled',
  // The session ended but the server could not be asked how.
  unknown: 'unknown',
  // Paid at the provider, but the server could not apply it to the plan.
  unapplied: 'unapplied',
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

export interface IBillingSessionExpectation {
  years?: number;
  amount?: number;
}

const openInBrowser = (url: string) => {
  const isMocked = isInheritanceBillingMocked();
  if (!isAllowedBillingUrl(url, { isMocked })) return false;

  if (isMocked && getInheritanceBillingMockScenario().skipBrowser) {
    return true;
  }

  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
};

const isSessionAsShown = (
  session: InheritanceBillingSessionResponse,
  expected?: IBillingSessionExpectation,
) => {
  if (!expected) return true;

  const isSame = (actual?: number | null, shown?: number) =>
    actual === undefined ||
    actual === null ||
    shown === undefined ||
    actual === shown;

  return (
    isSame(session.years, expected.years) &&
    isSame(session.amount, expected.amount)
  );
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
  const [isCancelling, setIsCancelling] = useState(false);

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

  const finishPaid = useCallback(
    async (
      status: InheritanceBillingSessionStatusResponse,
      session: InheritanceBillingSessionResponse,
    ) => {
      const { onPaid, onError } = paramsRef.current;

      try {
        await onPaid?.(status, session);
      } catch (error) {
        setState(BillingSessionStateMap.idle);
        onError(error);
        return;
      }

      setResult(status);
      setState(BillingSessionStateMap.paid);
    },
    [],
  );

  // Asks the server to close the session and reports how it really ended:
  // paid, closed without a payment, or unknown when the server cannot say.
  const endSession = useCallback(
    async (
      session: InheritanceBillingSessionResponse,
      authTokenConfig: AuthTokenConfig,
      closedState: BillingSessionState,
    ) => {
      const requests = [
        inheritanceBillingService.cancelSession,
        inheritanceBillingService.getSessionStatus,
      ];

      for (const request of requests) {
        try {
          const response = await request({
            sessionId: session.sessionId,
            authTokenConfig,
          });
          const status = response.result?.status;

          if (response.result && status === 'paid') {
            await finishPaid(response.result, session);
            return;
          }

          if (status === 'unapplied') {
            setState(BillingSessionStateMap.unapplied);
            return;
          }

          if (status === 'expired' || status === 'failed') {
            setState(closedState);
            return;
          }
        } catch (error) {
          logger.warn(
            'Billing session end check failed',
            toLoggableError(error),
          );
        }
      }

      setState(BillingSessionStateMap.unknown);
    },
    [finishPaid],
  );

  const poll = useCallback(async () => {
    const session = sessionRef.current;
    const { authTokenConfig } = paramsRef.current;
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
      logger.warn(
        'Billing session status check failed',
        toLoggableError(error),
      );
    }

    if (sessionRef.current?.sessionId !== session.sessionId) return;

    if (
      isBillingServerError(
        response?.error,
        ServerErrorType.BILLING_SESSION_NOT_FOUND,
      )
    ) {
      // The server no longer knows the session, so how it ended is unknown.
      sessionRef.current = undefined;
      setState(BillingSessionStateMap.unknown);
      return;
    }

    if (!response?.result || response.result.status === 'pending') {
      // A declined card keeps the session pending, so its expiry ends the wait.
      // The local clock only decides when to ask; the server says how it ended.
      const expiresAt = parseServerDate(
        response?.result?.expiresAt ?? session.expiresAt,
      );

      if (expiresAt && Date.now() >= expiresAt) {
        sessionRef.current = undefined;
        await endSession(
          session,
          authTokenConfig,
          BillingSessionStateMap.expired,
        );
        return;
      }

      scheduleNext();
      return;
    }

    const status = response.result;
    sessionRef.current = undefined;

    if (status.status === 'paid') {
      await finishPaid(status, session);
      return;
    }

    if (status.status === 'unapplied') {
      setState(BillingSessionStateMap.unapplied);
      return;
    }

    // `failed` is not produced for cards; the contract says to treat it like
    // `expired`.
    setState(BillingSessionStateMap.expired);
  }, [finishPaid, endSession]);

  const start = useCallback(
    async (
      createSession: BillingSessionCreator,
      expected?: IBillingSessionExpectation,
    ) => {
      const { authTokenConfig, onError } = paramsRef.current;
      if (!authTokenConfig) return false;

      stopPolling();
      sessionRef.current = undefined;
      setResult(undefined);
      setState(BillingSessionStateMap.creating);

      try {
        const response = await createSession(authTokenConfig);
        if (response.error) throw response.error;

        const session = response.result;
        const isUsable =
          isSessionAsShown(session, expected) && openInBrowser(session.url);

        if (!isUsable) {
          // Nothing was opened, so the session is made unpayable again.
          inheritanceBillingService
            .cancelSession({ sessionId: session.sessionId, authTokenConfig })
            .catch(() => undefined);
          throw new Error('Billing session does not match what was shown');
        }

        sessionRef.current = session;
        setActiveSession(session);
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

  // Makes the session unpayable on the server. The server may answer that it
  // was paid in the meantime, which then counts as a payment.
  const cancel = useCallback(async () => {
    const session = sessionRef.current;
    const { authTokenConfig } = paramsRef.current;

    stopPolling();
    sessionRef.current = undefined;

    if (!session || !authTokenConfig) {
      setState(BillingSessionStateMap.cancelled);
      return;
    }

    setIsCancelling(true);

    try {
      await endSession(
        session,
        authTokenConfig,
        BillingSessionStateMap.cancelled,
      );
    } finally {
      setIsCancelling(false);
    }
  }, [stopPolling, endSession]);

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
    isCancelling,
    start,
    reopen,
    cancel,
    reset,
  };
};
