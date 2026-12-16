import { getCoinSupport } from '@cypherock/coin-support';
import { IPreparedTransaction } from '@cypherock/coin-support-interfaces';
import {
  convertToUnit,
  getDefaultUnit,
  getZeroUnit,
} from '@cypherock/coin-support-utils';
import { CoinFamily } from '@cypherock/coins';
import { BigNumber } from '@cypherock/cysync-utils';
import { IAccount } from '@cypherock/db-interfaces';
import { ExchangeApp } from '@cypherock/sdk-app-exchange';
import { ManagerApp } from '@cypherock/sdk-app-manager';
import { hexToUint8Array } from '@cypherock/sdk-utils';
import { useCallback, useEffect, useRef, useState } from 'react';

import { DeviceTask, useDeviceTask } from '~/hooks';
import { analyticsService, ANALYTICS_EVENTS } from '~/services/analytics';
import {
  checkPrivateSendSupport,
  createPrivateSend,
  estimatePrivateSend,
  getPrivateSendErrorCode,
  getPrivateSendErrorMax,
  getPrivateSendErrorMin,
  getPrivateSendErrorMinUsd,
  IPrivateSendEstimate,
  IPrivateSendOrder,
} from '~/services/privateSendService';
import { selectLanguage, useAppSelector } from '~/store';
import { createCustomError } from '~/utils';
import logger from '~/utils/logger';

export type PrivateSendError =
  | 'unavailable'
  | 'noRoute'
  | 'amountTooLow'
  | 'amountTooHigh'
  | 'invalidRecipient'
  | 'unsupportedInput'
  | 'generic';

// 'intro' is the first-switch pop-up, 'explainer' is the (i) button pop-up
export type PrivateSendInfoMode = 'intro' | 'explainer';

export type PrivateSendStep =
  | 'idle'
  | 'verifying'
  | 'creating'
  | 'storing'
  | 'done';

const ESTIMATE_DEBOUNCE_MS = 800;
const SUPPORT_CACHE_MS = 5 * 60 * 1000;
const SUPPORT_ATTEMPTS = 3;
const SUPPORT_RETRY_DELAY_MS = 1500;

const UNAVAILABLE_CODES = [
  'UNSUPPORTED_CHAIN',
  'UNKNOWN_TOKEN',
  'TOKEN_NOT_SUPPORTED',
];

const mapEstimateError = (error: any): PrivateSendError => {
  const code = getPrivateSendErrorCode(error);
  if (code && UNAVAILABLE_CODES.includes(code)) return 'unavailable';
  if (code === 'NO_ROUTE') return 'noRoute';
  if (code === 'AMOUNT_TOO_LOW') return 'amountTooLow';
  if (code === 'AMOUNT_TOO_HIGH') return 'amountTooHigh';
  if (code === 'INVALID_RECIPIENT') return 'invalidRecipient';
  return 'generic';
};

const MAX_XRP_DESTINATION_TAG = 4294967295;

const readOutputTag = (familyId: string, output: unknown): string => {
  const out = output as
    | { destinationTag?: unknown; memo?: unknown }
    | undefined;
  if (familyId === 'xrp') {
    const tag = out?.destinationTag;
    return tag === undefined || tag === null ? '' : String(tag);
  }
  if (familyId === 'stellar') {
    const value = (out?.memo as { value?: unknown } | undefined)?.value;
    return value === undefined || value === null ? '' : String(value);
  }
  return '';
};

const isValidDepositTag = (familyId: string, tag: string): boolean => {
  if (familyId === 'xrp')
    return /^[0-9]+$/.test(tag) && Number(tag) <= MAX_XRP_DESTINATION_TAG;
  if (familyId === 'stellar') return tag !== '';
  return false;
};

const normalizeDepositTag = (
  familyId: string,
  raw: string | number | null | undefined,
): string | undefined => {
  const tag = raw === undefined || raw === null ? '' : `${raw}`;
  if (tag === '') return '';
  if (!isValidDepositTag(familyId, tag)) return undefined;
  return familyId === 'xrp' ? String(Number(tag)) : tag;
};

const isSignedTransactionSafe = (params: {
  toSign: IPreparedTransaction | undefined;
  familyId: string;
  depositAddress: string;
  depositTag: string;
  orderedAmount: string;
}): boolean => {
  const { toSign, familyId, depositAddress, depositTag, orderedAmount } =
    params;
  const signOutput = toSign?.userInputs.outputs[0];

  const signAmount = new BigNumber(signOutput?.amount ?? 'NaN');
  const ordered = new BigNumber(orderedAmount);
  const isSameAmount =
    !signAmount.isNaN() &&
    !ordered.isNaN() &&
    !signAmount.isLessThan(ordered) &&
    !signAmount.isGreaterThan(ordered);
  const isDepositOutput =
    toSign?.userInputs.outputs.length === 1 &&
    signOutput?.address === depositAddress;
  const validation = toSign?.validation as
    | {
        outputs?: boolean[];
        isInvalidDestinationTag?: boolean;
        isInvalidMemo?: boolean;
      }
    | undefined;
  const isDepositTagCorrect =
    readOutputTag(familyId, signOutput) === depositTag &&
    validation?.outputs?.[0] === true &&
    !validation.isInvalidDestinationTag &&
    !validation.isInvalidMemo;

  return isSameAmount && isDepositOutput && isDepositTagCorrect;
};

export interface IUsePrivateSendParams {
  selectedAccount: IAccount | undefined;
  transaction: IPreparedTransaction | undefined;
  transactionRef: React.MutableRefObject<IPreparedTransaction | undefined>;
  prepare: (
    txn: IPreparedTransaction,
  ) => Promise<IPreparedTransaction | undefined>;
  onError: (e?: any) => void;
  // Starts the on-device signing once the order is created
  startSigning: () => Promise<void>;
  applyDepositTag: (
    familyId: CoinFamily,
    txn: IPreparedTransaction,
    tag: string,
  ) => void;
  enabled: boolean;
}

export const usePrivateSend = ({
  selectedAccount,
  transaction,
  transactionRef,
  prepare,
  onError,
  startSigning,
  applyDepositTag,
  enabled,
}: IUsePrivateSendParams) => {
  const lang = useAppSelector(selectLanguage);
  const displayText = lang.strings.send.privateSend;

  const [isPrivateSend, setIsPrivateSendState] = useState(false);
  const [privateSendInfoMode, setPrivateSendInfoMode] = useState<
    PrivateSendInfoMode | undefined
  >();
  const [estimate, setEstimate] = useState<IPrivateSendEstimate | undefined>();
  const [errorMax, setErrorMax] = useState<number | undefined>();
  const [errorMin, setErrorMin] = useState<
    { value: number; isUsd: boolean } | undefined
  >();
  const [estimateError, setEstimateError] = useState<
    PrivateSendError | undefined
  >();
  const [isEstimating, setIsEstimating] = useState(false);
  const [order, setOrder] = useState<IPrivateSendOrder | undefined>();
  const [finalRecipient, setFinalRecipient] = useState<string | undefined>();
  const [step, setStep] = useState<PrivateSendStep>('idle');

  // Whether the selected asset can be sent privately. It stays false until the
  // server confirms it, so a failed check just leaves Public send available
  const [isSupported, setIsSupported] = useState(false);
  // Overall limits (in the asset's unit) when the server knows them
  const [limits, setLimits] = useState<
    { min: number; max: number } | undefined
  >();
  const supportCacheRef = useRef<
    Map<
      string,
      { supported: boolean; limits?: { min: number; max: number }; at: number }
    >
  >(new Map());

  const flowOpenRef = useRef(false);

  const orderCreatedRef = useRef(false);
  const verificationRunningRef = useRef(false);
  const currentAssetIdRef = useRef<string | undefined>();
  currentAssetIdRef.current = selectedAccount?.assetId;

  // Inputs for the device tasks (tasks are created per render, so they read
  // the latest values from refs)
  const attestInputRef = useRef<
    | { appletId: number; walletId: string; chain: string; recipient: string }
    | undefined
  >();
  const signatureRef = useRef<string | undefined>();
  const depositAddressesRef = useRef<Set<string>>(new Set());

  const getSenderAddress = async (account: IAccount) =>
    getCoinSupport(account.familyId).getAccountAddress({ account });

  const getAmountInDefaultUnit = (account: IAccount, zeroUnitAmount: string) =>
    convertToUnit({
      amount: zeroUnitAmount,
      coinId: account.parentAssetId,
      assetId: account.assetId,
      fromUnitAbbr: getZeroUnit(account.parentAssetId, account.assetId).abbr,
      toUnitAbbr: getDefaultUnit(account.parentAssetId, account.assetId).abbr,
    }).amount;

  const getDefaultUnitAbbr = () =>
    selectedAccount
      ? getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
          .abbr
      : '';

  // ---- device tasks ----
  const attestTask: DeviceTask<{
    signature: Uint8Array;
    index: number;
    serial: Uint8Array;
  }> = async connection => {
    const input = attestInputRef.current;
    if (!input) throw new Error('Private send inputs missing');

    const manager = await ManagerApp.create(connection);
    const deviceInfo = await manager.getDeviceInfo();

    const app = await ExchangeApp.create(connection);
    await app.initiatePrivateSend({
      from: {
        appletId: input.appletId,
        walletId: hexToUint8Array(input.walletId),
      },
    });
    await app.attestRecipient({
      chain: input.chain,
      address: input.recipient,
    });
    const data = await app.getSignature();

    return {
      serial: deviceInfo.deviceSerial,
      signature: data.signature,
      index: data.index,
    };
  };

  const storeTask: DeviceTask<void> = async connection => {
    if (!signatureRef.current)
      throw createCustomError(displayText.errors.failedTitle);

    const app = await ExchangeApp.create(connection);
    await app.storeSignature({
      signature: hexToUint8Array(signatureRef.current),
    });
  };

  const closeTask: DeviceTask<void> = async connection => {
    const app = await ExchangeApp.create(connection);
    await app.closeFlow();
  };

  const attest = useDeviceTask(attestTask, { dontExecuteTask: true });
  const store = useDeviceTask(storeTask, { dontExecuteTask: true });
  const closeFlow = useDeviceTask(closeTask, { dontExecuteTask: true });

  // Best effort: never let cleanup break the caller
  const closeDeviceFlow = async () => {
    if (!flowOpenRef.current) return;
    flowOpenRef.current = false;
    try {
      await attest.abort();
      await store.abort();
      await closeFlow.run();
    } catch (error) {
      logger.warn('Private send: could not close exchange flow', { error });
    }
  };

  // ---- estimate ----
  const outputs = transaction?.userInputs.outputs;
  const output = outputs?.[0] as
    | {
        address?: string;
        amount?: string;
        destinationTag?: number;
        memo?: unknown;
      }
    | undefined;

  const hasUnsupportedInput =
    (outputs?.length ?? 0) > 1 ||
    typeof output?.destinationTag === 'number' ||
    Boolean(output?.memo);

  const isAddressValid = Boolean(transaction?.validation.outputs?.[0]);
  const hasAmount =
    output?.amount !== undefined &&
    output.amount !== '' &&
    new BigNumber(output.amount).isGreaterThan(0);

  // The estimate only runs while Private is selected and supported. It waits
  // for the inputs to settle (debounce) and aborts the previous call whenever
  // they change, so a call is made only for the latest inputs.
  useEffect(() => {
    if (!enabled || !isPrivateSend || !isSupported) return undefined;

    const currentAddress = output?.address?.toLowerCase();
    if (currentAddress && depositAddressesRef.current.has(currentAddress))
      return undefined;

    if (hasUnsupportedInput) {
      setEstimate(undefined);
      setErrorMin(undefined);
      setErrorMax(undefined);
      setEstimateError('unsupportedInput');
      return undefined;
    }

    if (!selectedAccount || !output?.address || !isAddressValid || !hasAmount) {
      setEstimate(undefined);
      setEstimateError(undefined);
      setErrorMin(undefined);
      setErrorMax(undefined);
      return undefined;
    }

    // Known limits: tell the user right away, without calling the server
    if (limits) {
      const value = Number(
        getAmountInDefaultUnit(selectedAccount, output.amount ?? '0'),
      );
      if (value < limits.min || value > limits.max) {
        setEstimate(undefined);
        setErrorMax(limits.max);
        if (value < limits.min) {
          setErrorMin({ value: limits.min, isUsd: false });
          setEstimateError('amountTooLow');
        } else {
          setErrorMin(undefined);
          setEstimateError('amountTooHigh');
        }
        return undefined;
      }
    }

    setEstimate(undefined);
    setEstimateError(undefined);
    setErrorMin(undefined);
    setErrorMax(undefined);
    setIsEstimating(true);

    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      logger.info('Private send: requesting estimate');
      try {
        const senderAddress = await getSenderAddress(selectedAccount);
        const result = await estimatePrivateSend(
          {
            currency: selectedAccount.assetId,
            amount: getAmountInDefaultUnit(
              selectedAccount,
              output.amount ?? '0',
            ),
            senderAddress,
            recipientAddress: output.address ?? '',
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setEstimate(result.data.data);
      } catch (error: any) {
        if (controller.signal.aborted || error?.code === 'ERR_CANCELED') return;
        logger.warn('Private send: estimate failed', {
          code: getPrivateSendErrorCode(error),
        });
        setErrorMax(getPrivateSendErrorMax(error));
        const tokenMin = getPrivateSendErrorMin(error);
        const usdMin = getPrivateSendErrorMinUsd(error);
        if (tokenMin !== undefined)
          setErrorMin({ value: tokenMin, isUsd: false });
        else if (usdMin !== undefined)
          setErrorMin({ value: usdMin, isUsd: true });
        else setErrorMin(undefined);
        setEstimateError(mapEstimateError(error));
      } finally {
        if (!controller.signal.aborted) setIsEstimating(false);
      }
    }, ESTIMATE_DEBOUNCE_MS);

    return () => {
      clearTimeout(timeout);
      controller.abort();
      setIsEstimating(false);
    };
  }, [
    enabled,
    isPrivateSend,
    isSupported,
    limits,
    selectedAccount?.__id,
    output?.address,
    output?.amount,
    isAddressValid,
    hasUnsupportedInput,
  ]);

  // Support differs per asset, so forget the previous answer on a new account
  useEffect(() => {
    setIsSupported(false);
    setLimits(undefined);
  }, [enabled, selectedAccount?.__id]);

  const verifyPrivateSendSupport = useCallback(async () => {
    if (!enabled || !selectedAccount) return;

    const { assetId } = selectedAccount;
    const applySupport = (
      supported: boolean,
      assetLimits?: { min: number; max: number },
    ) => {
      if (currentAssetIdRef.current !== assetId) return;
      setIsSupported(supported);
      setLimits(assetLimits);
    };

    const cached = supportCacheRef.current.get(assetId);
    if (cached && Date.now() - cached.at < SUPPORT_CACHE_MS) {
      applySupport(cached.supported, cached.limits);
      return;
    }

    for (let attempt = 0; attempt < SUPPORT_ATTEMPTS; attempt += 1) {
      if (currentAssetIdRef.current !== assetId) return;
      try {
        const response = await checkPrivateSendSupport({ currency: assetId });
        const data = response.data?.data;
        const supported = data?.supported === true;
        const assetLimits =
          supported && Number.isFinite(data?.min) && Number.isFinite(data?.max)
            ? { min: data.min as number, max: data.max as number }
            : undefined;
        supportCacheRef.current.set(assetId, {
          supported,
          limits: assetLimits,
          at: Date.now(),
        });
        applySupport(supported, assetLimits);
        return;
      } catch (error) {
        logger.warn('Private send: support check failed', {
          attempt: attempt + 1,
          code: getPrivateSendErrorCode(error),
        });
        if (attempt < SUPPORT_ATTEMPTS - 1)
          await new Promise(resolve => {
            setTimeout(resolve, SUPPORT_RETRY_DELAY_MS);
          });
      }
    }

    applySupport(false);
  }, [enabled, selectedAccount]);

  // A different account has different support, so go back to public send
  useEffect(() => {
    setIsPrivateSendState(false);
    setEstimate(undefined);
    setEstimateError(undefined);
    setErrorMin(undefined);
    setErrorMax(undefined);
  }, [selectedAccount?.__id]);

  // Lives as long as the send dialog, so a reopened dialog shows it again
  const hasSeenIntro = useRef(false);

  const setIsPrivateSend = (value: boolean) => {
    setIsPrivateSendState(value);
    if (value && !hasSeenIntro.current) {
      hasSeenIntro.current = true;
      setPrivateSendInfoMode('intro');
    }
    setEstimate(undefined);
    setEstimateError(undefined);
    setErrorMin(undefined);
    setErrorMax(undefined);

    // The memo and destination tag inputs are hidden for a private send, so
    // clear anything already entered
    const txn = transactionRef.current;
    const first = txn?.userInputs.outputs[0] as
      | { destinationTag?: unknown; memo?: unknown }
      | undefined;
    if (
      value &&
      txn &&
      first &&
      (first.destinationTag !== undefined || first.memo !== undefined)
    ) {
      first.destinationTag = undefined;
      first.memo = undefined;
      prepare(txn);
    }
  };

  // Private send is only allowed when a valid estimate exists
  const canContinuePrivateSend =
    isPrivateSend && !isEstimating && estimate !== undefined && !estimateError;

  // ---- verification + order creation ----
  const clearAttempt = () => {
    signatureRef.current = undefined;
    attestInputRef.current = undefined;
    setOrder(undefined);
    setFinalRecipient(undefined);
    setStep('idle');
  };

  const getFailedError = () =>
    createCustomError(
      displayText.errors.failedTitle,
      displayText.errors.failedDescription,
    );

  const handleVerificationFailure = async (error: any) => {
    logger.error('Private send: verification failed', {
      message: error?.message,
      code: getPrivateSendErrorCode(error) ?? error?.code,
    });
    analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_FAILED, {
      error: error?.message || 'Unknown error',
      step: 'private_send',
    });

    clearAttempt();
    await closeDeviceFlow();

    // Device/user errors keep their own message; server errors get ours
    if (error?.response) {
      // Known server reasons (no route, amount out of range, unsupported
      // asset, invalid recipient) get their own text
      const reason = mapEstimateError(error);
      onError(
        reason === 'generic'
          ? getFailedError()
          : createCustomError(
              displayText.errors.failedTitle,
              displayText.errors[reason],
            ),
      );
    } else {
      onError(error);
    }
  };

  const attestRecipient = async (account: IAccount, recipient: string) => {
    attestInputRef.current = {
      appletId: getCoinSupport(account.familyId).getAppId(),
      walletId: account.walletId,
      chain: account.parentAssetId,
      recipient,
    };

    const attested = await attest.run();
    if (attested.error || !attested.result)
      throw attested.error ?? new Error('Could not verify the recipient');
    return attested.result;
  };

  const createOrder = async (
    account: IAccount,
    recipient: string,
    amount: string,
    attested: { signature: Uint8Array; serial: Uint8Array; index: number },
  ) => {
    const senderAddress = await getSenderAddress(account);
    const response = await createPrivateSend({
      currency: account.assetId,
      amount: getAmountInDefaultUnit(account, amount),
      senderAddress,
      recipientAddress: recipient,
      recipientAddressSignature: Buffer.from(attested.signature).toString(
        'hex',
      ),
      deviceSerial: Buffer.from(attested.serial).toString('hex'),
      index: attested.index,
    });

    if (response.status !== 200 || !response.data.success)
      throw new Error('Private send order was not created');
    return response.data;
  };

  const runVerification = async () => {
    // Never start on top of an exchange flow that is still open on the device
    await closeDeviceFlow();
    const txn = transactionRef.current;
    const account = selectedAccount;
    if (!txn || !account) return;

    const recipient = txn.userInputs.outputs[0]?.address;
    const amount = txn.userInputs.outputs[0]?.amount;
    if (!recipient || !amount) return;

    try {
      if (depositAddressesRef.current.has(recipient.toLowerCase()))
        throw getFailedError();

      setStep('verifying');
      setOrder(undefined);
      setFinalRecipient(recipient);
      flowOpenRef.current = true;

      const attested = await attestRecipient(account, recipient);

      setStep('creating');
      const orderData = await createOrder(account, recipient, amount, attested);

      const depositTag = normalizeDepositTag(
        account.familyId,
        orderData.exchangeAddressAdditionalData,
      );
      if (depositTag === undefined) throw getFailedError();

      signatureRef.current = orderData.exchangeAddressSignature;

      setStep('storing');
      const stored = await store.run();
      if (stored.error) throw stored.error;

      setOrder(orderData);

      // The on-chain transaction goes to the deposit address; the final
      // recipient was already confirmed on the device
      depositAddressesRef.current.add(orderData.exchangeAddress.toLowerCase());
      orderCreatedRef.current = true;
      txn.userInputs.outputs[0].address = orderData.exchangeAddress;
      if (depositTag !== '')
        applyDepositTag(account.familyId as CoinFamily, txn, depositTag);
      const prepared = await prepare(txn);
      const isSafe = isSignedTransactionSafe({
        toSign: transactionRef.current,
        familyId: account.familyId,
        depositAddress: orderData.exchangeAddress,
        depositTag,
        orderedAmount: amount,
      });
      if (!prepared || !isSafe) throw getFailedError();

      setStep('done');
      await startSigning();
    } catch (error: any) {
      await handleVerificationFailure(error);
    }
  };

  const startVerification = async () => {
    if (verificationRunningRef.current) return;
    if (orderCreatedRef.current) {
      onError(getFailedError());
      return;
    }
    verificationRunningRef.current = true;
    try {
      await runVerification();
    } finally {
      verificationRunningRef.current = false;
    }
  };

  const discardPrivateSendOrder = () => {
    if (!orderCreatedRef.current) return false;
    orderCreatedRef.current = false;
    depositAddressesRef.current.clear();
    setIsPrivateSendState(false);
    setEstimate(undefined);
    setEstimateError(undefined);
    setErrorMin(undefined);
    setErrorMax(undefined);
    return true;
  };

  // Called when the whole dialog closes
  const cleanUpPrivateSend = async () => {
    clearAttempt();
    await closeDeviceFlow();
  };

  return {
    isPrivateSend,
    setIsPrivateSend,
    privateSendInfoMode,
    setPrivateSendInfoMode,
    isPrivateSendSupported: isSupported,
    privateEstimate: estimate,
    privateEstimateError: estimateError,
    privateErrorMin: errorMin,
    privateLimits: limits,
    privateErrorMax: errorMax,
    isEstimatingPrivateSend: isEstimating,
    canContinuePrivateSend,
    privateOrder: order,
    privateFinalRecipient: finalRecipient,
    privateStep: step,
    privateDefaultUnit: getDefaultUnitAbbr(),
    startPrivateSendVerification: startVerification,
    cleanUpPrivateSend,
    discardPrivateSendOrder,
    verifyPrivateSendSupport,
  };
};
