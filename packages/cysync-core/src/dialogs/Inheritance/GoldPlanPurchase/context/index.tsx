import { insertInheritancePlan } from '@cypherock/cysync-core-services';
import { IInheritancePlan, IWallet } from '@cypherock/db-interfaces';
import React, {
  Context,
  FC,
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useRef,
  useEffect,
} from 'react';

import { constants, routes, ServerErrorType } from '~/constants';
import {
  createInheritanceDevSessionAuthTokenConfig,
  getInheritanceDevSessionWallet,
} from '~/services/inheritance/devSession';
import { AuthTokenConfig } from '~/services/utils';
import {
  useAsync,
  useMemoReturn,
  useNavigateTo,
  useStateWithRef,
} from '~/hooks';
import {
  addYearsToTimestamp,
  BILLING_REASON_CARD_COUNTRY,
  inheritanceBillingMock,
  inheritanceBillingService,
  isInheritanceBillingMocked,
  MOCK_AUTH_TOKENS,
  MOCK_CHECKOUT_WALLET_ID,
  InheritanceBillingSessionResponse,
  InheritanceBillingSessionStatusResponse,
  inheritancePlanService,
  inheritanceLoginService,
  InheritanceUserTypeMap,
  parseServerDate,
  toPlanBilling,
  normalizeActivationCode,
  toStoredPlanBilling,
} from '~/services';
import { ReminderPeriod } from '~/services/inheritance/login/schema';
import { selectLanguage, useAppSelector } from '~/store';
import { getDB } from '~/utils';

import {
  GoldPlanCheckoutFailure,
  GoldPlanPaymentMethod,
  IGoldPlanActivationDetails,
  InheritanceGoldPlanPurchaseDialogContextInterface,
  IWalletForSelection,
} from './types';
import { tabIndicies, useGoldPlanDialogHanlders } from './useDialogHandler';
import { useExecutorRegistration } from './useExecutorRegistraion';
import { useNomineeRegistration } from './useNomineeRegistration';

import {
  BillingSessionStateMap,
  getServerPlanDates,
  fetchPlanBilling,
  isBillingServerError,
  isCoverAutoRenewEnabled,
  updateInheritancePlanBilling,
  useBillingConfig,
  useBillingSession,
  useEncryptMessage,
  useSession,
  useWalletAuth,
  WalletAuthLoginStep,
} from '../../hooks';

export interface IUserDetails {
  name: string;
  email: string;
  alternateEmail: string;
}

export const InheritanceGoldPlanPurchaseDialogContext: Context<InheritanceGoldPlanPurchaseDialogContextInterface> =
  createContext<InheritanceGoldPlanPurchaseDialogContextInterface>(
    {} as InheritanceGoldPlanPurchaseDialogContextInterface,
  );

export interface InheritanceGoldPlanPurchaseDialogProps {
  // Development only: opens straight at checkout against the billing mock.
  isMockCheckout?: boolean;
  // Development only: opens at checkout for a seeded local-server wallet.
  devSessionWalletId?: string;
}

export interface InheritanceGoldPlanPurchaseDialogContextProviderProps
  extends InheritanceGoldPlanPurchaseDialogProps {
  children: ReactNode;
}

const mockCheckoutWallet = {
  __id: MOCK_CHECKOUT_WALLET_ID,
  name: 'Mock Wallet',
} as IWallet;

const mockAuthTokenConfig: AuthTokenConfig = {
  accessToken: MOCK_AUTH_TOKENS.accessToken,
};

export const InheritanceGoldPlanPurchaseDialogProvider: FC<
  InheritanceGoldPlanPurchaseDialogContextProviderProps
> = ({
  children,
  isMockCheckout: isMockCheckoutRequested,
  devSessionWalletId,
}) => {
  const [devSessionWallet] = useState(() =>
    devSessionWalletId && isCoverAutoRenewEnabled()
      ? getInheritanceDevSessionWallet(devSessionWalletId)
      : undefined,
  );
  const [devSessionAccessToken, setDevSessionAccessToken] = useState(
    devSessionWallet?.accessToken,
  );

  const isMockCheckout =
    Boolean(isMockCheckoutRequested) &&
    isInheritanceBillingMocked() &&
    isCoverAutoRenewEnabled();

  const {
    onClose,
    onNext,
    onPrevious,
    goTo,
    currentTab,
    currentDialog,
    isDeviceRequired,
    tabs,
  } = useGoldPlanDialogHanlders(isMockCheckout || Boolean(devSessionWallet));

  // Development only: every mock checkout starts without a plan.
  useState(() => {
    if (isMockCheckout) inheritanceBillingMock.seed({});
    return true;
  });

  const wallets = useAppSelector(state => state.wallet.wallets);
  const lang = useAppSelector(selectLanguage);
  const deletedWallets = useAppSelector(state => state.wallet.deletedWallets);
  const plans = useAppSelector(state => state.inheritance.inheritancePlans);

  const isPlanActive = (plan: IInheritancePlan, walletId: string) => {
    const now = Date.now();
    return (
      plan.walletId === walletId &&
      plan.purchasedAt &&
      plan.purchasedAt <= now &&
      plan.expireAt &&
      plan.expireAt >= now
    );
  };

  const allWallets = useMemo<IWalletForSelection[]>(() => {
    const deletedWalletIds = deletedWallets.map(e => e.__id);
    return wallets.map(e => ({
      ...e,
      isDeleted: deletedWalletIds.includes(e.__id),
      isActive: plans.some(plan => e.__id && isPlanActive(plan, e.__id)),
    }));
  }, [wallets, deletedWallets, plans]);

  const devSessionCheckoutWallet = devSessionWallet
    ? ({
        __id: devSessionWallet.walletId,
        name: devSessionWallet.walletName,
      } as IWallet)
    : undefined;
  const devSessionAuthTokenConfig = useMemo(
    () =>
      devSessionWallet && devSessionAccessToken
        ? createInheritanceDevSessionAuthTokenConfig(
            { ...devSessionWallet, accessToken: devSessionAccessToken },
            setDevSessionAccessToken,
          )
        : undefined,
    [devSessionWallet, devSessionAccessToken],
  );
  const [selectedWallet, setSelectedWallet] = useState<IWallet | undefined>(
    isMockCheckout ? mockCheckoutWallet : devSessionCheckoutWallet,
  );
  const [isSubmittingReminderDetails, setIsSubmittingReminderDetails] =
    useState(false);
  const [unhandledError, setUnhandledError] = useState<any>();

  const navigateTo = useNavigateTo();

  const [isTermsAccepted, setIsTermsAccepted] = useState(false);
  const [retryIndex, setRetryIndex] = useState(0);
  const [coupon, setCoupon, couponRef] = useStateWithRef('');
  const [applyingCouponError, setApplyingCouponError] = useState<
    | { heading: string; subtext: string; isForDifferentPlan?: boolean }
    | undefined
  >();
  const [couponDuration, setCouponDuration] = useState('');
  const [couponExpiryDate, setCouponExpiryDate] = useState<
    number | undefined
  >();
  const isAutoRenewFlow = useMemo(() => isCoverAutoRenewEnabled(), []);
  const [paymentMethod, setPaymentMethod] =
    useState<GoldPlanPaymentMethod>('card');
  const [years, setYears] = useState<number>(
    constants.inheritance.billing.defaultYears,
  );
  const [autoRenew, setAutoRenew] = useState(true);
  const [checkoutFailure, setCheckoutFailure] = useState<
    GoldPlanCheckoutFailure | undefined
  >();
  const [activationDetails, setActivationDetails] = useState<
    IGoldPlanActivationDetails | undefined
  >();
  const [reminderPeriod, setReminderPeriod] =
    useState<ReminderPeriod>('monthly');

  const onReminderDetailsSubmit = async () => {
    setIsSubmittingReminderDetails(true);
    try {
      if (!authTokenConfig) throw "Wallet auth doesn't have a valid token";

      const result = await inheritanceLoginService.updateReminder({
        frequency: reminderPeriod,
        authTokenConfig,
      });

      if (result.result?.success === false) {
        throw result.error ?? 'ReminderPeriod update failed';
      }

      if (!userDetails) {
        const planDetailsResult = await inheritancePlanService.getPlan({
          authTokenConfig,
        });

        if (planDetailsResult.error) {
          throw result.error ?? "Couldn't fetch plan details";
        }
        const fetchedDetails = {
          name: planDetailsResult.result.fullName,
          ...planDetailsResult.result.owner,
        } as IUserDetails;

        setUserDetails(fetchedDetails);
      }

      onNext();
    } catch (error: any) {
      onError(error);
    }
    setIsSubmittingReminderDetails(false);
  };

  const [isFetchingDetails, setIsFetchingDetails] = useState(false);

  const fetchExistingDetailsFromServer = async () => {
    if (isFetchingDetails) return;
    if (!authTokenConfig) throw "Wallet auth doesn't have a valid token";
    setIsFetchingDetails(true);
    const result = await inheritancePlanService.getPlan({
      authTokenConfig,
    });

    if (result.error) {
      setIsFetchingDetails(false);
      throw result.error ?? "Couldn't fetch plan details";
    }
    const fetchedDetails = {
      ...result.result.owner,
    } as IUserDetails;
    setUserDetails(fetchedDetails);

    const fetchedNomineeDetails = result.result.nominee;
    if (fetchedNomineeDetails) {
      setNomineeCount(fetchedNomineeDetails.length);
      fetchedNomineeDetails.forEach((details, index) =>
        updateNomineeDetails(details as IUserDetails, index),
      );
    }

    const fetchedExecutorDetails = result.result.executor;
    if (fetchedExecutorDetails) {
      const nomineeIndex = Math.max(
        fetchedNomineeDetails
          ?.map(details => details.email)
          .indexOf(fetchedExecutorDetails.nominee?.[0]) ?? 0,
        0,
      );
      setHaveExecutor(true);
      updateExecutorFields(
        fetchedExecutorDetails as IUserDetails,
        nomineeIndex,
      );
    }

    if (result.result.emailConfig?.frequency)
      setReminderPeriod(
        (result.result.emailConfig.frequency as ReminderPeriod) ?? 'monthly',
      );
    setIsFetchingDetails(false);
  };

  const onError = useCallback((e?: any) => {
    setUnhandledError(e);
  }, []);

  const clearErrors = useCallback(() => {
    setUnhandledError(undefined);
  }, []);

  const [userDetailPrefillData, setUserDetailPrefillData] =
    useState<IUserDetails>({
      name: '',
      email: '',
      alternateEmail: '',
    });

  const walletAuthService = useWalletAuth(onError, setUserDetailPrefillData);
  const encryptMessageService = useEncryptMessage(onError);
  const sessionService = useSession(onError);
  const sessionIdRef = useRef<string | undefined>();

  const authTokenConfig = useMemo(
    () =>
      isMockCheckout
        ? mockAuthTokenConfig
        : devSessionAuthTokenConfig ?? walletAuthService.authTokenConfig,
    [walletAuthService, isMockCheckout, devSessionAuthTokenConfig],
  );
  const onRetryFuncMap = useMemo<
    Record<number, Record<number, (() => boolean) | undefined> | undefined>
  >(
    () => ({
      [tabIndicies.instructions.tabNumber]: {
        [tabIndicies.instructions.dialogs.video]: () => true,
      },
      [tabIndicies.wallet.tabNumber]: {
        [tabIndicies.wallet.dialogs.fetchRequestId]: () => true,
        [tabIndicies.wallet.dialogs.walletAuth]: () => true,
        [tabIndicies.wallet.dialogs.validateSignature]: () => true,
      },
      [tabIndicies.encryption.tabNumber]: {
        [tabIndicies.encryption.dialogs.deviceEncryption]: () => true,
        [tabIndicies.encryption.dialogs.encryptionLoader]: () => true,
      },
      [tabIndicies.message.tabNumber]: {
        [tabIndicies.message.dialogs.video]: () => true,
      },
      ...(isAutoRenewFlow
        ? {
            [tabIndicies.checkout.tabNumber]: {
              [tabIndicies.checkout.dialogs.checkout]: () => true,
              [tabIndicies.checkout.dialogs.waiting]: () => {
                goTo(
                  tabIndicies.checkout.tabNumber,
                  tabIndicies.checkout.dialogs.checkout,
                );
                return true;
              },
            },
            [tabIndicies.success.tabNumber]: {
              [tabIndicies.success.dialogs.success]: () => true,
              [tabIndicies.success.dialogs.offer]: () => true,
              [tabIndicies.success.dialogs.saveCardWaiting]: () => {
                goTo(
                  tabIndicies.success.tabNumber,
                  tabIndicies.success.dialogs.offer,
                );
                return true;
              },
              [tabIndicies.success.dialogs.autoRenewOn]: () => true,
            },
          }
        : {}),
    }),
    [],
  );

  const onRetry = useCallback(() => {
    const retryLogic = onRetryFuncMap[currentTab]?.[currentDialog];
    if (retryLogic) {
      setRetryIndex(v => v + 1);
      retryLogic();
    } else {
      resetAll();
      goTo(0);
    }

    setUnhandledError(undefined);
  }, [currentTab, currentDialog, onRetryFuncMap, walletAuthService.reset]);

  const walletAuthFetchRequestId = useCallback(() => {
    if (!selectedWallet?.__id) {
      return;
    }

    walletAuthService.fetchRequestId(
      selectedWallet.__id,
      InheritanceUserTypeMap.owner,
      'seed-based',
      true,
    );
  }, [selectedWallet, walletAuthService.fetchRequestId]);

  const encryptPinStart = useCallback(async () => {
    if (!selectedWallet?.__id) {
      return;
    }

    let sessionId = await sessionService.getIsActive();

    if (!sessionId) {
      sessionId = await sessionService.start();
    }

    sessionIdRef.current = sessionId;

    if (sessionId) {
      encryptMessageService.start(selectedWallet.__id, {
        personalMessage,
        cardLocation,
      });
    }
  }, [selectedWallet, encryptMessageService, sessionService]);

  const setupPlanHandler = useCallback(async () => {
    if (
      !encryptMessageService.encryptedMessages ||
      !authTokenConfig ||
      !selectedWallet ||
      !sessionIdRef.current
    )
      return false;

    const result = await inheritancePlanService.create({
      encryptedData: encryptMessageService.encryptedMessages,
      sessionId: sessionIdRef.current,
      authTokenConfig,
    });

    if (result.error) {
      throw result.error;
    }

    const db = getDB();
    await insertInheritancePlan(db, {
      walletId: selectedWallet.__id ?? '',
      isNominee: false,
      type: 'gold',
      walletName: selectedWallet.name,
    });

    return true;
  }, [
    encryptMessageService.encryptedMessages,
    authTokenConfig,
    selectedWallet,
  ]);

  const [setupPlan, isSettingUpPlan, isSetupPlanCompleted, resetSetupPlan] =
    useAsync(setupPlanHandler, onError);

  const applyCouponHandler = useCallback(
    async (typedCoupon: string) => {
      setApplyingCouponError(undefined);

      if (!authTokenConfig) return false;

      const _coupon = normalizeActivationCode(typedCoupon);

      try {
        const result = isMockCheckout
          ? { result: await inheritanceBillingMock.checkCoupon(_coupon) }
          : await inheritancePlanService.checkCoupon({
              coupon: _coupon,
              authTokenConfig,
            });

        if (result.error) throw result.error;
        if (result.result.planType !== 'GOLD')
          throw { isForDifferentPlan: true };

        setCouponDuration(result.result?.duration ?? '');
        setCouponExpiryDate(parseServerDate(result.result?.expiryDate));
        setCoupon(_coupon);
      } catch (error: any) {
        // Refusals that are not about the code itself keep their own text.
        const ownMessage = [
          ServerErrorType.TOO_MANY_REQUESTS,
          ServerErrorType.COUPON_EXPIRED,
        ].find(type => isBillingServerError(error, type));

        const paymentError = lang.strings.inheritance.dialog.payment.error;
        const codeSubtext = error?.isForDifferentPlan
          ? paymentError.differentPlanSubtext
          : paymentError.subtext;
        const ownText = ownMessage
          ? lang.strings.errors.serverErrors[ownMessage]
          : undefined;

        setApplyingCouponError({
          heading: ownText?.heading ?? paymentError.errorHeading,
          subtext: ownText ? ownText.subtext ?? '' : codeSubtext,
          isForDifferentPlan: Boolean(error?.isForDifferentPlan),
        });
        return false;
      }

      return true;
    },
    [authTokenConfig, onNext],
  );

  const [applyCoupon, isApplyingCoupon, isCouponApplied, resetApplyCoupon] =
    useAsync(applyCouponHandler, onError);

  const activateCouponHandler = useCallback(async () => {
    if (!authTokenConfig || !couponRef.current || !selectedWallet) return false;

    if (isMockCheckout) {
      const mockDates = await inheritanceBillingMock.activateCoupon();
      setActivationDetails({ expireAt: mockDates.expireAt });
      return true;
    }

    const result = await inheritancePlanService.activate({
      coupon: couponRef.current,
      authTokenConfig,
    });

    if (result.error) {
      throw result.error;
    }

    const planDates = await getServerPlanDates(authTokenConfig);
    const purchasedAt = planDates.purchasedAt ?? Date.now();
    const activationBilling = planDates.billing;

    const db = getDB();
    await insertInheritancePlan(db, {
      walletId: selectedWallet.__id ?? '',
      isNominee: false,
      type: 'gold',
      walletName: selectedWallet.name,
      purchasedAt,
      expireAt:
        planDates.expireAt ??
        purchasedAt +
          1000 *
            60 *
            60 *
            24 *
            365 *
            parseInt(couponDuration.split(' ')[0], 10),
      ...(activationBilling
        ? { billing: toStoredPlanBilling(activationBilling) }
        : {}),
    });

    setActivationDetails({
      expireAt: planDates.expireAt,
      billing: activationBilling,
    });

    return true;
  }, [authTokenConfig, selectedWallet, couponDuration]);

  const [
    activateCoupon,
    isActivatingCoupon,
    isCouponActivated,
    resetActivateCoupon,
  ] = useAsync(activateCouponHandler, onError);

  const removeCoupon = useCallback(() => {
    setCoupon('');
    setCouponExpiryDate(undefined);
    resetApplyCoupon();
    resetActivateCoupon();
  }, []);

  const billingConfig = useBillingConfig({
    authTokenConfig,
    isEnabled: isAutoRenewFlow,
  });

  const [isBillingRefused, setIsBillingRefused] = useState(false);
  const isCardPaymentAvailable =
    billingConfig.isCardPaymentAvailable && !isBillingRefused;

  useEffect(() => {
    if (!isCardPaymentAvailable) setPaymentMethod('code');
  }, [isCardPaymentAvailable]);

  // A server with billing switched off is not an error for the user: the
  // activation code path still works.
  const onBillingError = useCallback(
    (error?: any) => {
      if (isBillingServerError(error, ServerErrorType.BILLING_DISABLED)) {
        setIsBillingRefused(true);
        return;
      }

      onError(error);
    },
    [onError],
  );

  const onCheckoutPaid = async (
    status: InheritanceBillingSessionStatusResponse,
    session: InheritanceBillingSessionResponse,
  ) => {
    if (!selectedWallet) return;

    const purchasedAt = parseServerDate(status.activationDate) ?? Date.now();
    let serverExpiry = parseServerDate(
      status.expiryDate ?? status.billing?.expiryDate,
    );
    let billing = toPlanBilling(status.billing);

    if (serverExpiry === undefined || !billing) {
      const fetched = await fetchPlanBilling(authTokenConfig);
      serverExpiry = serverExpiry ?? fetched.expireAt;
      billing = billing ?? fetched.billing;
    }

    // The local plan row needs a date; the estimate is only used when the
    // server could not be read at all and is replaced by the next sync.
    const expireAt =
      serverExpiry ?? addYearsToTimestamp(purchasedAt, session.years ?? years);
    const paidCard = status.payment?.card;

    if (!isMockCheckout) {
      await insertInheritancePlan(getDB(), {
        walletId: selectedWallet.__id ?? '',
        isNominee: false,
        type: 'gold',
        walletName: selectedWallet.name,
        purchasedAt,
        expireAt,
        ...(billing ? { billing: toStoredPlanBilling(billing) } : {}),
      });
    }

    setActivationDetails({
      expireAt,
      billing,
      paidAmount: status.payment?.amount ?? session.amount ?? undefined,
      paidCurrency: status.payment?.currency ?? session.currency ?? undefined,
      paidCard:
        paidCard?.brand && paidCard.last4
          ? { brand: paidCard.brand, last4: paidCard.last4 }
          : undefined,
      isAutoRenewRefused: status.reason === BILLING_REASON_CARD_COUNTRY,
    });
  };

  const checkoutSession = useBillingSession({
    authTokenConfig,
    onError: onBillingError,
    onPaid: onCheckoutPaid,
  });

  const startCardCheckout = useCallback(() => {
    if (!billingConfig.isLoaded) return;

    setCheckoutFailure(undefined);
    checkoutSession.start(
      auth =>
        inheritanceBillingService.createCheckout({
          years,
          autoRenew,
          authTokenConfig: auth,
        }),
      { years, amount: billingConfig.pricePerYear * years },
    );
  }, [
    checkoutSession.start,
    years,
    autoRenew,
    billingConfig.isLoaded,
    billingConfig.pricePerYear,
  ]);

  useEffect(() => {
    const { state } = checkoutSession;
    const { checkout, success } = tabIndicies;

    if (state === BillingSessionStateMap.waiting) {
      goTo(checkout.tabNumber, checkout.dialogs.waiting);
    } else if (state === BillingSessionStateMap.paid) {
      goTo(success.tabNumber, success.dialogs.success);
    } else if (
      state === BillingSessionStateMap.expired ||
      state === BillingSessionStateMap.cancelled
    ) {
      setCheckoutFailure('cancelled');
      goTo(checkout.tabNumber, checkout.dialogs.checkout);
    } else if (
      state === BillingSessionStateMap.unknown ||
      state === BillingSessionStateMap.unapplied
    ) {
      setCheckoutFailure(state);
      goTo(checkout.tabNumber, checkout.dialogs.checkout);
    }
  }, [checkoutSession.state]);

  const onSaveCardPaid = async (
    status: InheritanceBillingSessionStatusResponse,
  ) => {
    if (!selectedWallet?.__id) return;

    const isAutoRenewRefused = status.reason === BILLING_REASON_CARD_COUNTRY;
    let billing = toPlanBilling(status.billing);
    let expireAt = parseServerDate(
      status.expiryDate ?? status.billing?.expiryDate,
    );

    if (!billing) {
      const fetched = await fetchPlanBilling(authTokenConfig);
      billing = fetched.billing;
      expireAt = expireAt ?? fetched.expireAt;
    }

    await updateInheritancePlanBilling(selectedWallet.__id, {
      billing,
      expireAt,
    });

    setActivationDetails(details => ({
      ...details,
      expireAt: expireAt ?? details?.expireAt,
      billing,
      isAutoRenewRefused,
    }));
  };

  const saveCardSession = useBillingSession({
    authTokenConfig,
    onError: onBillingError,
    onPaid: onSaveCardPaid,
  });

  const startSaveCard = useCallback(() => {
    saveCardSession.start(auth =>
      inheritanceBillingService.createSetup({
        purpose: 'enableAutoRenew',
        authTokenConfig: auth,
      }),
    );
  }, [saveCardSession.start]);

  useEffect(() => {
    const { state } = saveCardSession;
    const { success } = tabIndicies;

    if (state === BillingSessionStateMap.waiting) {
      goTo(success.tabNumber, success.dialogs.saveCardWaiting);
    } else if (state === BillingSessionStateMap.paid) {
      goTo(success.tabNumber, success.dialogs.autoRenewOn);
    } else if (
      state === BillingSessionStateMap.expired ||
      state === BillingSessionStateMap.cancelled ||
      state === BillingSessionStateMap.unknown ||
      state === BillingSessionStateMap.unapplied
    ) {
      goTo(success.tabNumber, success.dialogs.offer);
    }
  }, [saveCardSession.state]);

  const resetAll = useCallback(() => {
    resetSetupPlan();
    resetApplyCoupon();
    resetActivateCoupon();
    setApplyingCouponError(undefined);
    setCoupon('');
    setCouponDuration('');
    setCouponExpiryDate(undefined);
    setCheckoutFailure(undefined);
    setIsBillingRefused(false);
    setActivationDetails(undefined);
    checkoutSession.reset();
    saveCardSession.reset();
    setSelectedWallet(undefined);
    setRetryIndex(v => v + 1);
    setIsOnSummaryPage(false);
    walletAuthService.reset();
    encryptMessageService.reset();
    sessionService.reset();
  }, [walletAuthService.reset, encryptMessageService.reset, resetSetupPlan]);

  const registerUser = useCallback(
    async (params: IUserDetails) => {
      const isSuccess = await walletAuthService.registerUser({
        ...params,
        walletName: selectedWallet?.name,
      });

      if (isSuccess) {
        setUserDetails(params);
        goTo(tabIndicies.owner.tabNumber, tabIndicies.owner.dialogs.verifyOtp);
      }
    },
    [walletAuthService.registerUser, selectedWallet],
  );

  const [personalMessage, setPersonalMessage] = useState('');
  const [cardLocation, setCardLocation] = useState('');
  const [userDetails, setUserDetails] = useState<IUserDetails>();
  const [isOnSummaryPage, setIsOnSummaryPage] = useState(false);

  const {
    onNomineeDetailsSubmit,
    isSubmittingNomineeDetails,
    nomineeCount,
    setNomineeCount,
    nomineeDetails,
    updateNomineeDetails,
    nomineeOtpSubmit,
    clearNomineeDetails,
    nomineeOtpVerificationDetails,
    nominees,
    onNomineeOtpSubmit,
  } = useNomineeRegistration(
    onError,
    onNext,
    goTo,
    isOnSummaryPage,
    authTokenConfig,
  );

  useEffect(() => {
    if (nomineeCount === 1 && authTokenConfig !== undefined) {
      inheritanceLoginService.clearMetaData({
        resetNominee: true,
        authTokenConfig,
      });
    }
  }, [nomineeCount]);

  const {
    haveExecutor,
    setHaveExecutor,
    onExecutorSelected,
    onExecutorDetailsSubmit,
    isSubmittingExecutorDetails,
    executorNomineeIndex,
    executorDetails,
    executorMessage,
    setExecutorMessage,
    onExecutorMessageSubmit,
    updateExecutorFields,
  } = useExecutorRegistration(
    onError,
    onNext,
    goTo,
    isOnSummaryPage,
    nominees,
    authTokenConfig,
  );

  useEffect(() => {
    if (!haveExecutor && authTokenConfig !== undefined) {
      inheritanceLoginService.clearMetaData({
        resetExecutor: true,
        authTokenConfig,
      });
    }
  }, [haveExecutor]);

  const onNextActionMapPerDialog = useMemo<
    Record<number, Record<number, (() => boolean) | undefined> | undefined>
  >(
    () => ({
      [tabIndicies.wallet.tabNumber]: {
        [tabIndicies.wallet.dialogs.fetchRequestId]: () => {
          if (walletAuthService.currentStep === WalletAuthLoginStep.completed) {
            goTo(tabIndicies.nominieeAndExecutor.tabNumber);
            return true;
          }

          return false;
        },
        [tabIndicies.wallet.dialogs.validateSignature]: () => {
          if (!walletAuthService.isRegisterationRequired) {
            goTo(
              tabIndicies.owner.tabNumber,
              tabIndicies.owner.dialogs.verifyOtp,
            );
            return true;
          }

          return false;
        },
      },
    }),
    [walletAuthService.isRegisterationRequired, walletAuthService.currentStep],
  );

  const fallbackToWalletSelect = useCallback(() => {
    resetSetupPlan();
    resetApplyCoupon();
    resetActivateCoupon();
    setRetryIndex(v => v + 1);
    walletAuthService.reset();
    encryptMessageService.reset();
    goTo(tabIndicies.wallet.tabNumber, tabIndicies.wallet.dialogs.selectWallet);
  }, [walletAuthService.reset, encryptMessageService.reset, resetSetupPlan]);

  const onNextCallback = useCallback(() => {
    const action = onNextActionMapPerDialog[currentTab]?.[currentDialog];

    let doNext = true;

    if (action) {
      doNext = !action();
    }

    if (doNext) {
      onNext();
    }
  }, [onNext, currentTab, currentDialog]);

  const onPreviousActionMapPerDialog = useMemo<
    Record<number, Record<number, (() => boolean) | undefined> | undefined>
  >(
    () => ({
      [tabIndicies.owner.tabNumber]: {
        [tabIndicies.owner.dialogs.userDetails]: () => {
          fallbackToWalletSelect();
          return true;
        },
        [tabIndicies.owner.dialogs.verifyOtp]: () => {
          fallbackToWalletSelect();
          return true;
        },
      },
      [tabIndicies.nominieeAndExecutor.tabNumber]: {
        [tabIndicies.nominieeAndExecutor.dialogs.nomineeCountSelect]: () => {
          fallbackToWalletSelect();
          return true;
        },
        [tabIndicies.nominieeAndExecutor.dialogs.executorSelect]: () => {
          if (nomineeCount === 2) {
            goTo(
              tabIndicies.nominieeAndExecutor.tabNumber,
              tabIndicies.nominieeAndExecutor.dialogs.secondNomineeDetails,
            );
          } else {
            goTo(
              tabIndicies.nominieeAndExecutor.tabNumber,
              tabIndicies.nominieeAndExecutor.dialogs.firstNomineeDetails,
            );
          }
          return true;
        },
      },
      [tabIndicies.message.tabNumber]: {
        [tabIndicies.message.dialogs.video]: () => {
          if (!haveExecutor) {
            goTo(
              tabIndicies.nominieeAndExecutor.tabNumber,
              tabIndicies.nominieeAndExecutor.dialogs.executorSelect,
            );
            return true;
          }
          return false;
        },
      },
      [tabIndicies.reminder.tabNumber]: {
        [tabIndicies.reminder.dialogs.reminderInput]: () => {
          if (!haveExecutor) {
            goTo(
              tabIndicies.message.tabNumber,
              tabIndicies.message.dialogs.personalMessageInput,
            );
            return true;
          }
          return false;
        },
      },
    }),
    [fallbackToWalletSelect, haveExecutor, nomineeCount],
  );

  const onPreviousCallback = useCallback(() => {
    const action = onPreviousActionMapPerDialog[currentTab]?.[currentDialog];

    let doPrevious = true;

    if (action) {
      doPrevious = !action();
    }

    if (doPrevious) {
      onPrevious();
    }
  }, [onPrevious, currentTab, currentDialog]);

  const onCloseCallback = useCallback(() => {
    checkoutSession.reset();
    saveCardSession.reset();

    if (
      isSetupPlanCompleted ||
      isCouponActivated ||
      checkoutSession.state === BillingSessionStateMap.paid
    ) {
      navigateTo(routes.inheritance.home.path);
    }

    onClose();
  }, [isSetupPlanCompleted, isCouponActivated, checkoutSession.state, onClose]);

  const clearCheckoutFailure = useCallback(() => {
    setCheckoutFailure(undefined);
  }, []);

  const overriddenCurrentMilestone = useMemo(
    () => (isOnSummaryPage ? tabIndicies.summary.tabNumber : undefined),
    [isOnSummaryPage],
  );

  const ctx = useMemoReturn({
    onNext: onNextCallback,
    onPrevious: onPreviousCallback,
    onClose: onCloseCallback,
    tabs,
    goTo,
    currentTab,
    currentDialog,
    isDeviceRequired,
    allWallets,
    selectedWallet,
    setSelectedWallet,
    registerUser,
    unhandledError,
    onRetry,
    retryIndex,
    clearErrors,
    walletAuthDeviceEvents: walletAuthService.deviceEvents,
    walletAuthFetchRequestId,
    walletAuthIsFetchingRequestId: walletAuthService.isFetchingRequestId,
    walletAuthStart: walletAuthService.startWalletAuth,
    walletAuthValidateSignature: walletAuthService.validateSignature,
    walletAuthIsValidatingSignature: walletAuthService.isValidatingSignature,
    walletAuthStep: walletAuthService.currentStep,
    walletAuthAbort: walletAuthService.abortWalletAuth,
    walletAuthReset: walletAuthService.reset,
    onRegister: walletAuthService.registerUser,
    isRegisteringUser: walletAuthService.isRegisteringUser,
    otpVerificationDetails: walletAuthService.otpVerificationDetails,
    verifyOtp: walletAuthService.verifyOtp,
    isVerifyingOtp: walletAuthService.isVerifyingOtp,
    encryptPinStart,
    encryptPinAbort: encryptMessageService.abort,
    encryptPinDeviceEvents: encryptMessageService.deviceEvents,
    encryptPinIsCompleted: encryptMessageService.isEncrypted,
    setupPlan,
    isSettingUpPlan,
    isSetupPlanCompleted,
    isTermsAccepted,
    setIsTermsAccepted,
    coupon,
    applyCoupon,
    isApplyingCoupon,
    isCouponApplied,
    activateCoupon,
    isActivatingCoupon,
    isCouponActivated,
    removeCoupon,
    applyingCouponError,
    couponDuration,
    onNomineeDetailsSubmit,
    isSubmittingNomineeDetails,
    nomineeCount,
    setNomineeCount,
    personalMessage,
    setPersonalMessage,
    cardLocation,
    setCardLocation,
    nomineeDetails,
    userDetails,
    isEstablishingSession: sessionService.isStartingSession,
    isRegisterationRequired: walletAuthService.isRegisterationRequired,
    reminderPeriod,
    setReminderPeriod,
    isSubmittingReminderDetails,
    onReminderDetailsSubmit,
    updateNomineeDetails,
    nomineeOtpSubmit,
    clearNomineeDetails,
    nomineeOtpVerificationDetails,
    overriddenCurrentMilestone,
    isOnSummaryPage,
    setIsOnSummaryPage,
    haveExecutor,
    setHaveExecutor,
    onExecutorSelected,
    onExecutorDetailsSubmit,
    isSubmittingExecutorDetails,
    executorNomineeIndex,
    executorDetails,
    executorMessage,
    setExecutorMessage,
    onExecutorMessageSubmit,
    fetchExistingDetailsFromServer,
    userDetailPrefillData,
    onNomineeOtpSubmit,
    isAutoRenewFlow,
    billingConfig,
    isCardPaymentAvailable,
    isBillingRefused,
    paymentMethod,
    setPaymentMethod,
    years,
    setYears,
    autoRenew,
    setAutoRenew,
    couponExpiryDate,
    startCardCheckout,
    isStartingCardCheckout:
      checkoutSession.state === BillingSessionStateMap.creating,
    isCancellingCardCheckout: checkoutSession.isCancelling,
    isCancellingSaveCard: saveCardSession.isCancelling,
    reopenCardCheckout: checkoutSession.reopen,
    cancelCardCheckout: checkoutSession.cancel,
    checkoutFailure,
    clearCheckoutFailure,
    activationDetails,
    startSaveCard,
    isStartingSaveCard:
      saveCardSession.state === BillingSessionStateMap.creating,
    reopenSaveCard: saveCardSession.reopen,
    cancelSaveCard: saveCardSession.cancel,
  });

  return (
    <InheritanceGoldPlanPurchaseDialogContext.Provider value={ctx}>
      {children}
    </InheritanceGoldPlanPurchaseDialogContext.Provider>
  );
};

InheritanceGoldPlanPurchaseDialogProvider.defaultProps = {
  isMockCheckout: undefined,
  devSessionWalletId: undefined,
};

export function useInheritanceGoldPlanPurchaseDialog(): InheritanceGoldPlanPurchaseDialogContextInterface {
  return useContext(InheritanceGoldPlanPurchaseDialogContext);
}
