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

import { constants } from '~/constants';
import { useMemoReturn } from '~/hooks';
import {
  addYearsToTimestamp,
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
} as const;

export type InheritanceBillingAction =
  (typeof InheritanceBillingActionMap)[keyof typeof InheritanceBillingActionMap];

export type InheritanceBillingDialogStep = 'confirm' | 'waiting' | 'success';

export type InheritanceBillingPaymentFailure = 'failed' | 'cancelled';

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

  const [step, setStep] = useState<InheritanceBillingDialogStep>('confirm');
  const [years, setYears] = useState<number>(
    constants.inheritance.billing.defaultYears,
  );
  const [isUpdatingAutoRenew, setIsUpdatingAutoRenew] = useState(false);
  const [paymentFailure, setPaymentFailure] = useState<
    InheritanceBillingPaymentFailure | undefined
  >();

  const { unhandledError, setUnhandledError } = useCaptureUnhandledErrors();

  const { authTokenConfig } = useAuthTokenConfig({
    walletId,
    authType: 'SEED',
  });

  const billingConfig = useBillingConfig({ authTokenConfig, isEnabled: true });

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
    if (action === InheritanceBillingActionMap.addYears) {
      await applyBilling({
        billing: toPlanBilling(status.billing),
        expireAt:
          parseServerDate(status.expiryDate ?? status.billing?.expiryDate) ??
          (expireAt ? addYearsToTimestamp(expireAt, years) : undefined),
      });
      return;
    }

    const autoRenewFallback =
      action === InheritanceBillingActionMap.turnOn
        ? true
        : billing?.autoRenew ?? true;

    await applyBilling({
      billing: toPlanBilling({
        ...status.billing,
        autoRenew: status.billing?.autoRenew ?? autoRenewFallback,
        card: status.billing?.card ?? status.payment?.card,
      }),
      expireAt: parseServerDate(
        status.expiryDate ?? status.billing?.expiryDate,
      ),
    });
  };

  const session = useBillingSession({
    authTokenConfig,
    onError: setUnhandledError,
    onPaid: onSessionPaid,
  });

  const startSetupSession = useCallback(() => {
    session.start(auth =>
      inheritanceBillingService.createSetup({ authTokenConfig: auth }),
    );
  }, [session.start]);

  const updateAutoRenew = async (enabled: boolean) => {
    setIsUpdatingAutoRenew(true);

    try {
      const response = await inheritanceBillingService.setAutoRenew({
        enabled,
        authTokenConfig,
      });
      if (response.error) throw response.error;

      const fallback: IInheritancePlanBilling = {
        ...billing,
        autoRenew: enabled,
        status: enabled
          ? InheritanceBillingStatusMap.active
          : InheritanceBillingStatusMap.autoRenewOff,
      };

      await applyBilling({
        billing: toPlanBilling(response.result.billing) ?? fallback,
        expireAt: parseServerDate(response.result.billing?.expiryDate),
      });
      setStep('success');
    } catch (error) {
      setUnhandledError(error);
    } finally {
      setIsUpdatingAutoRenew(false);
    }
  };

  const onConfirm = () => {
    setPaymentFailure(undefined);

    if (action === InheritanceBillingActionMap.addYears) {
      session.start(auth =>
        inheritanceBillingService.addYears({ years, authTokenConfig: auth }),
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
      state === BillingSessionStateMap.failed ||
      state === BillingSessionStateMap.expired ||
      state === BillingSessionStateMap.cancelled
    ) {
      if (action === InheritanceBillingActionMap.updateCard) {
        onClose();
        return;
      }

      setPaymentFailure(
        state === BillingSessionStateMap.failed ? 'failed' : 'cancelled',
      );
      setStep('confirm');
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
