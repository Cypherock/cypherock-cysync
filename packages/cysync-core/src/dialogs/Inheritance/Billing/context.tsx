import {
  IInheritancePlanBilling,
  InheritanceBillingStatusMap,
} from '@cypherock/db-interfaces';
import React, {
  Context,
  FC,
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { constants, ServerErrorType } from '~/constants';
import { useMemoReturn } from '~/hooks';
import {
  BILLING_REASON_CARD_COUNTRY,
  inheritanceBillingMock,
  isInheritanceBillingMocked,
  isMockInheritancePlan,
  inheritanceBillingService,
  InheritanceBillingSessionStatusResponse,
  parseServerDate,
  toPlanBilling,
} from '~/services';
import {
  closeDialog,
  selectInheritancePlans,
  updateInheritancePlanDetails,
  useAppDispatch,
  useAppSelector,
} from '~/store';

import {
  BillingSessionStateMap,
  IBillingConfig,
  fetchPlanBilling,
  isBillingServerError,
  updateInheritancePlanBilling,
  useBillingConfig,
  useBillingSession,
} from '../hooks';
import { useAuthTokenConfig } from '../hooks/useAuthConfig';
import { useCaptureUnhandledErrors } from '../hooks/useCatpureUnhandledErrors';

export const InheritanceBillingActionMap = {
  updateCard: 'updateCard',
  addYears: 'addYears',
  turnOn: 'turnOn',
  turnOff: 'turnOff',
  renew: 'renew',
} as const;

export type InheritanceBillingAction =
  (typeof InheritanceBillingActionMap)[keyof typeof InheritanceBillingActionMap];

export type InheritanceBillingDialogStep = 'confirm' | 'waiting' | 'success';

export type InheritanceBillingPaymentFailure =
  | 'cancelled'
  | 'unknown'
  | 'unapplied';

export interface InheritanceBillingDialogProps {
  walletId: string;
  action: InheritanceBillingAction;
}

export interface InheritanceBillingDialogContextInterface {
  action: InheritanceBillingAction;
  step: InheritanceBillingDialogStep;
  walletName: string;
  billing?: IInheritancePlanBilling;
  expireAt?: number;
  billingConfig: IBillingConfig;
  usesSetupSession: boolean;
  years: number;
  setYears: (years: number) => void;
  isSubmitting: boolean;
  paymentFailure?: InheritanceBillingPaymentFailure;
  isRecheckingPlan: boolean;
  isAutoRenewRefused: boolean;
  isCancelling: boolean;
  sessionAmount?: number;
  onConfirm: () => void;
  onReopen: () => void;
  onCancelSession: () => void;
  onClose: () => void;
  onRetry: () => void;
  unhandledError?: any;
}

export const InheritanceBillingDialogContext: Context<InheritanceBillingDialogContextInterface> =
  createContext<InheritanceBillingDialogContextInterface>(
    {} as InheritanceBillingDialogContextInterface,
  );

export interface InheritanceBillingDialogProviderProps
  extends InheritanceBillingDialogProps {
  children: ReactNode;
}

export const InheritanceBillingDialogProvider: FC<
  InheritanceBillingDialogProviderProps
> = ({ children, walletId, action }) => {
  const dispatch = useAppDispatch();

  const plans = useAppSelector(selectInheritancePlans);
  const plan = useMemo(
    () => plans.find(p => p.walletId === walletId),
    [plans, walletId],
  );
  const planDetails = useAppSelector(
    state => state.inheritance.inheritancePlanDetails[walletId],
  );

  const billing = planDetails?.billing ?? plan?.billing;
  const expireAt = planDetails?.expiryDate ?? plan?.expireAt;
  const hasCard = Boolean(billing?.card);

  const usesSetupSession =
    action === InheritanceBillingActionMap.updateCard ||
    (action === InheritanceBillingActionMap.turnOn && !hasCard);

  const isPaymentAction =
    action === InheritanceBillingActionMap.addYears ||
    action === InheritanceBillingActionMap.renew;

  const [step, setStep] = useState<InheritanceBillingDialogStep>('confirm');
  const [years, setYears] = useState<number>(
    constants.inheritance.billing.defaultYears,
  );
  const [isUpdatingAutoRenew, setIsUpdatingAutoRenew] = useState(false);
  const [isAutoRenewRefused, setIsAutoRenewRefused] = useState(false);
  const [paymentFailure, setPaymentFailure] = useState<
    InheritanceBillingPaymentFailure | undefined
  >();
  const [isRecheckingPlan, setIsRecheckingPlan] = useState(false);

  const { unhandledError, setUnhandledError } = useCaptureUnhandledErrors();

  const { authTokenConfig } = useAuthTokenConfig({
    walletId,
    authType: 'SEED',
  });

  // Development only: the mock answers for whichever mock plan is open.
  const [isMockSeeded] = useState(() => {
    if (isInheritanceBillingMocked() && isMockInheritancePlan(walletId)) {
      const isUsable = billing?.status !== 'lapsed';
      inheritanceBillingMock.seed({
        activationDate: plan?.purchasedAt,
        expiryDate: isUsable
          ? Math.max(expireAt ?? 0, billing?.graceEndsAt ?? 0) || undefined
          : expireAt,
        card: billing?.card,
        autoRenew: billing?.autoRenew,
      });
    }
    return true;
  });

  const billingConfig = useBillingConfig({
    authTokenConfig,
    isEnabled: isMockSeeded,
  });

  const applyBilling = async (update: {
    billing?: IInheritancePlanBilling;
    expireAt?: number;
  }) => {
    await updateInheritancePlanBilling(walletId, update);

    if (planDetails) {
      dispatch(
        updateInheritancePlanDetails({
          walletId,
          planDetails: {
            ...planDetails,
            billing: update.billing ?? planDetails.billing,
            expiryDate: update.expireAt ?? planDetails.expiryDate,
          },
        }),
      );
    }
  };

  const onSessionPaid = async (
    status: InheritanceBillingSessionStatusResponse,
  ) => {
    const serverExpiry = parseServerDate(
      status.expiryDate ?? status.billing?.expiryDate,
    );
    const isRefused = status.reason === BILLING_REASON_CARD_COUNTRY;
    setIsAutoRenewRefused(isRefused);

    const paidBilling = toPlanBilling(status.billing);

    // A response without the new state is completed from the server, never
    // from what the client expects it to be.
    const fetched =
      paidBilling && serverExpiry !== undefined
        ? {}
        : await fetchPlanBilling(authTokenConfig);

    await applyBilling({
      billing: paidBilling ?? fetched.billing,
      expireAt: serverExpiry ?? fetched.expireAt,
    });
  };

  const session = useBillingSession({
    authTokenConfig,
    onError: setUnhandledError,
    onPaid: onSessionPaid,
  });

  const startSetupSession = useCallback(() => {
    session.start(auth =>
      inheritanceBillingService.createSetup({
        purpose:
          action === InheritanceBillingActionMap.updateCard
            ? 'updateCard'
            : 'enableAutoRenew',
        authTokenConfig: auth,
      }),
    );
  }, [session.start, action]);

  const updateAutoRenew = async (enabled: boolean) => {
    setIsUpdatingAutoRenew(true);

    try {
      const response = await inheritanceBillingService.setAutoRenew({
        enabled,
        authTokenConfig,
      });
      if (
        enabled &&
        isBillingServerError(
          response.error,
          ServerErrorType.BILLING_CARD_REQUIRED,
        )
      ) {
        startSetupSession();
        return;
      }
      if (response.error) throw response.error;

      const updatedBilling = toPlanBilling(response.result.billing);
      const fetched = updatedBilling
        ? {}
        : await fetchPlanBilling(authTokenConfig);

      await applyBilling({
        billing: updatedBilling ?? fetched.billing,
        expireAt:
          parseServerDate(response.result.billing?.expiryDate) ??
          fetched.expireAt,
      });
      setStep('success');
    } catch (error) {
      setUnhandledError(error);
    } finally {
      setIsUpdatingAutoRenew(false);
    }
  };

  const onConfirm = () => {
    if (paymentFailure === 'unapplied') return;
    if (isPaymentAction && (!billingConfig.isLoaded || isRecheckingPlan)) {
      return;
    }

    setPaymentFailure(undefined);
    const expected = { years, amount: billingConfig.pricePerYear * years };

    // The server refuses a new purchase for a plan that is still running, so
    // such a plan is extended instead.
    const isPlanRunning =
      billing?.status !== InheritanceBillingStatusMap.lapsed &&
      Boolean(expireAt && expireAt > Date.now());

    if (action === InheritanceBillingActionMap.renew && !isPlanRunning) {
      // A lapsed plan is bought again; its auto-renew setting stays off until
      // the owner turns it on.
      session.start(
        auth =>
          inheritanceBillingService.createCheckout({
            years,
            autoRenew: false,
            authTokenConfig: auth,
          }),
        expected,
      );
    } else if (
      action === InheritanceBillingActionMap.addYears ||
      action === InheritanceBillingActionMap.renew
    ) {
      session.start(
        auth =>
          inheritanceBillingService.addYears({ years, authTokenConfig: auth }),
        expected,
      );
    } else if (usesSetupSession) {
      startSetupSession();
    } else {
      updateAutoRenew(action === InheritanceBillingActionMap.turnOn);
    }
  };

  const onClose = useCallback(() => {
    session.reset();
    dispatch(closeDialog('inheritanceBilling'));
  }, [session.reset, dispatch]);

  // Card updates have nothing to confirm, so the browser page opens at once.
  useEffect(() => {
    if (action === InheritanceBillingActionMap.updateCard) {
      startSetupSession();
    }
  }, []);

  useEffect(() => {
    const { state } = session;

    if (state === BillingSessionStateMap.waiting) {
      setStep('waiting');
    } else if (state === BillingSessionStateMap.paid) {
      setStep('success');
    } else if (
      state === BillingSessionStateMap.expired ||
      state === BillingSessionStateMap.cancelled
    ) {
      if (action === InheritanceBillingActionMap.updateCard) {
        onClose();
        return;
      }

      setPaymentFailure('cancelled');
      setStep('confirm');
    } else if (state === BillingSessionStateMap.unapplied) {
      setPaymentFailure('unapplied');
      setStep('confirm');
    } else if (state === BillingSessionStateMap.unknown) {
      // How the session ended is not known, so the plan is read again before
      // another payment can be started.
      setIsRecheckingPlan(true);
      fetchPlanBilling(authTokenConfig)
        .then(applyBilling)
        .finally(() => {
          setIsRecheckingPlan(false);

          if (action === InheritanceBillingActionMap.updateCard) {
            onClose();
            return;
          }

          setPaymentFailure('unknown');
          setStep('confirm');
        });
    }
  }, [session.state]);

  const onRetry = () => {
    setUnhandledError(undefined);
    session.reset();
    setStep('confirm');

    if (action === InheritanceBillingActionMap.updateCard) {
      startSetupSession();
    }
  };

  const ctx = useMemoReturn({
    action,
    step,
    walletName: plan?.walletName ?? '',
    billing,
    expireAt,
    billingConfig,
    usesSetupSession,
    years,
    setYears,
    isSubmitting:
      isUpdatingAutoRenew || session.state === BillingSessionStateMap.creating,
    paymentFailure,
    isRecheckingPlan,
    isAutoRenewRefused,
    isCancelling: session.isCancelling,
    sessionAmount: session.session?.amount ?? undefined,
    onConfirm,
    onReopen: session.reopen,
    onCancelSession: session.cancel,
    onClose,
    onRetry,
    unhandledError,
  });

  return (
    <InheritanceBillingDialogContext.Provider value={ctx}>
      {children}
    </InheritanceBillingDialogContext.Provider>
  );
};

export function useInheritanceBillingDialog(): InheritanceBillingDialogContextInterface {
  return useContext(InheritanceBillingDialogContext);
}
