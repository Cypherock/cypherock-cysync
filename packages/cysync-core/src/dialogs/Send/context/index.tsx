// The ReactNodes won't be rendered as list so key is not required
/* eslint-disable react/jsx-key */
import { getCoinSupport } from '@cypherock/coin-support';
import { IPreparedBtcTransaction } from '@cypherock/coin-support-btc';
import {
  ICantonTransactionExpiryInput,
  IPreparedCantonTransaction,
  IPreparedCantonTransactionOutput,
} from '@cypherock/coin-support-canton';
import { IPreparedEvmTransaction } from '@cypherock/coin-support-evm';
import { IPreparedIcpTransaction } from '@cypherock/coin-support-icp';
import {
  CoinSupport,
  IPreparedTransaction,
  ISignTransactionEvent,
} from '@cypherock/coin-support-interfaces';
import { IPreparedSiaTransaction } from '@cypherock/coin-support-sia';
import {
  getRecipientKind,
  IPreparedZcashTransaction,
  ZcashErrorType,
} from '@cypherock/coin-support-zcash';
import { IPreparedSolanaTransaction } from '@cypherock/coin-support-solana';
import {
  IPreparedStarknetTransaction,
  StarknetSupport,
} from '@cypherock/coin-support-starknet';
import {
  IPreparedStellarTransaction,
  IPreparedStellarTransactionOutput,
  IStellarMemo,
  IStellarMemoType,
} from '@cypherock/coin-support-stellar';
import { IPreparedTronTransaction } from '@cypherock/coin-support-tron';
import {
  convertToUnit,
  formatDisplayAmount,
  formatDisplayPrice,
  getDefaultUnit,
  getParsedAmount,
  getZeroUnit,
} from '@cypherock/coin-support-utils';
import {
  IPreparedXrpTransaction,
  IPreparedXrpTransactionOutput,
} from '@cypherock/coin-support-xrp';
import { coinFamiliesMap, CoinFamily } from '@cypherock/coins';
import { ServerError, ServerErrorType } from '@cypherock/cysync-core-constants';
import { DropDownItemProps, parseLangTemplate } from '@cypherock/cysync-ui';
import { BigNumber } from '@cypherock/cysync-utils';
import {
  AccountTypeMap,
  IAccount,
  ITransaction,
  IWallet,
} from '@cypherock/db-interfaces';
import lodash from 'lodash';
import React, {
  Context,
  FC,
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from 'react';
import { Observer, Subscription } from 'rxjs';

import { openDeployAccountDialog, syncAccounts } from '~/actions';
import { LoaderDialog } from '~/components';
import {
  WalletConnectCallRequestMethodMap,
  deviceLock,
  useCurrency,
  useDevice,
  useWalletConnect,
} from '~/context';
import {
  ITabs,
  useAccountDropdown,
  useMemoReturn,
  useStateWithRef,
  useTabsAndDialogs,
  useValidTillTimer,
  useWalletDropdown,
} from '~/hooks';
import { ErrorActionMap, ErrorIconNameMap } from '~/constants/errors';
import { analyticsService, ANALYTICS_EVENTS } from '~/services/analytics';
import {
  IPrivateSendEstimate,
  IPrivateSendOrder,
  toHttpsUrl,
} from '~/services/privateSendService';
import {
  closeDialog,
  selectCurrentCurrencyPriceInfos,
  selectLanguage,
  useAppDispatch,
  useAppSelector,
} from '~/store';
import { createCustomError, getDB, getKeyDB } from '~/utils';
import logger from '~/utils/logger';

import {
  SummaryDialog,
  Recipient,
  FinalMessage,
  SelectionDialog,
  DeviceAction,
} from '../Dialogs';
import {
  PrivateSendInfoMode,
  PrivateSendError,
  PrivateSendStep,
  usePrivateSend,
} from '../hooks';

// Index of the recipient (amount, address) tab in `tabs`
const RECIPIENT_TAB_INDEX = 1;

export interface SendDialogContextInterface {
  source: SendFlowSource;
  tabs: ITabs;
  onNext: (tab?: number, dialog?: number) => void;
  onSelectionDialogNext: () => void;
  goTo: (tab: number, dialog?: number) => void;
  onPrevious: () => void;
  onClose: () => void;
  onRetry: () => void;
  error: any | undefined;
  currentTab: number;
  currentDialog: number;
  selectedWallet: IWallet | undefined;
  setSelectedWallet: React.Dispatch<React.SetStateAction<IWallet | undefined>>;
  walletDropdownList: DropDownItemProps[];
  handleWalletChange: (id?: string | undefined) => void;
  selectedAccount: IAccount | undefined;
  selectedAccountParent: IAccount | undefined;
  setSelectedAccount: React.Dispatch<
    React.SetStateAction<IAccount | undefined>
  >;
  accountDropdownList: DropDownItemProps[];
  handleAccountChange: (id?: string | undefined) => void;
  transaction: IPreparedTransaction | undefined;
  transactionRef: React.MutableRefObject<IPreparedTransaction | undefined>;
  setTransaction: (txn: IPreparedTransaction) => void;
  initialize: () => Promise<void>;
  prepare: (
    txn: IPreparedTransaction,
  ) => Promise<IPreparedTransaction | undefined>;
  isDeviceRequired: boolean;
  deviceEvents: Record<number, boolean | undefined>;
  startFlow: () => Promise<void>;
  storedTransaction: ITransaction | undefined;
  transactionLink: string | undefined;
  prepareAddressChanged: (val: string) => Promise<void>;
  prepareAmountChanged: (val: string) => Promise<void>;
  prepareTransactionRemarks: (val: string) => Promise<void>;
  prepareSendMax: (state: boolean) => Promise<string>;
  prepareDestinationTag: (tag: number) => Promise<void>;
  prepareMemo: (memo: string) => Promise<void>;
  prepareStellarMemo: (memo: IStellarMemo) => Promise<void>;
  prepareCantonMemo: (memo: string) => Promise<void>;
  prepareZcashMemo: (memo: string) => Promise<void>;
  prepareCantonExpiry: (expiry: ICantonTransactionExpiryInput) => Promise<void>;
  priceConverter: (val: string, inverse?: boolean) => string;
  updateUserInputs: (count: number) => void;
  isAccountSelectionDisabled: boolean | undefined;
  getDefaultGasLimit: () => string;
  getComputedFee: (
    coinFamily: CoinFamily,
    txn?: IPreparedTransaction,
  ) => string;
  defaultWalletId?: string;
  defaultAccountId?: string;
  getOutputError: (index: number) => string;
  getAmountError: (index: number) => string;
  getDestinationTagError: () => string;
  getMemoError: () => string;
  isPreparingTxn: boolean;
  validTill?: string;
  providerName?: string;
  isPrivateSendAvailable: boolean;
  isPrivateSend: boolean;
  setIsPrivateSend: (value: boolean) => void;
  privateSendInfoMode: PrivateSendInfoMode | undefined;
  setPrivateSendInfoMode: (value: PrivateSendInfoMode | undefined) => void;
  isPrivateSendSupported: boolean;
  privateEstimate: IPrivateSendEstimate | undefined;
  privateEstimateError: PrivateSendError | undefined;
  privateErrorMin: { value: number; isUsd: boolean } | undefined;
  privateLimits: { min: number; max: number } | undefined;
  privateErrorMax: number | undefined;
  isEstimatingPrivateSend: boolean;
  canContinuePrivateSend: boolean;
  privateOrder: IPrivateSendOrder | undefined;
  privateFinalRecipient: string | undefined;
  privateStep: PrivateSendStep;
  privateDefaultUnit: string;
  startPrivateSendVerification: () => Promise<void>;
  timer?: { minutes: string; seconds: string };
}

export const SendDialogContext: Context<SendDialogContextInterface> =
  createContext<SendDialogContextInterface>({} as SendDialogContextInterface);

export interface ToDetails {
  address: string;
  amount: string;
  extraInput?: string;
}

export enum SendFlowSource {
  DEFAULT = 0,
  SWAP,
}

export interface SendDialogProps {
  walletId?: string;
  accountId?: string;
  txnData?: Record<string, string>;
  prefillDetails?: Partial<ToDetails>;
  disableAccountSelection?: boolean;
  isWalletConnectRequest?: boolean;
  skipAccountSelection?: boolean;
  storeTransactionId?: (id: string) => void;
  onClose?: () => void;
  source?: SendFlowSource;
  onError?: (e?: any) => void;
  validTill?: string;
  providerName?: string;
}

export interface SendDialogContextProviderProps extends SendDialogProps {
  children: ReactNode;
}

export const SendDialogProvider: FC<SendDialogContextProviderProps> = ({
  children,
  walletId: defaultWalletId,
  accountId: defaultAccountId,
  txnData,
  prefillDetails,
  disableAccountSelection,
  isWalletConnectRequest,
  skipAccountSelection,
  storeTransactionId,
  onClose: injectedOnClose,
  source = SendFlowSource.DEFAULT,
  onError: injectedOnError,
  validTill,
  providerName,
}) => {
  const lang = useAppSelector(selectLanguage);
  const dispatch = useAppDispatch();
  const { currentCurrency } = useCurrency();
  const priceInfos = useAppSelector(state =>
    selectCurrentCurrencyPriceInfos(state, currentCurrency),
  );
  const deviceRequiredDialogsMap: Record<number, number[] | undefined> =
    useMemo(
      () => ({
        3: [0],
        4: [0],
      }),
      [],
    );

  const [error, setError] = useState<any | undefined>();
  const [signedTransaction, setSignedTransaction] = useState<
    string | undefined
  >();
  const [storedTransaction, setStoredTransaction] = useState<
    ITransaction | undefined
  >();
  const [transactionLink, setTransactionLink] = useState<string | undefined>();
  const [transaction, setTransaction, transactionRef] = useStateWithRef<
    IPreparedTransaction | undefined
  >(undefined);

  const coinSupport = useRef<CoinSupport | undefined>();
  const [deviceEvents, setDeviceEvents] = useState<
    Record<number, boolean | undefined>
  >({});
  const { connection } = useDevice();
  const flowSubscription = useRef<Subscription | undefined>();
  // Releases the device lock of the running sign flow
  const releaseFlowLock = useRef<(() => void) | undefined>();
  const { rejectCallRequest, approveCallRequest, callRequestData } =
    useWalletConnect();

  const {
    selectedWallet,
    setSelectedWallet,
    handleWalletChange,
    walletDropdownList,
  } = useWalletDropdown({
    walletId: defaultWalletId,
  });
  const {
    selectedAccount,
    setSelectedAccount,
    selectedAccountParent,
    handleAccountChange,
    accountDropdownList,
  } = useAccountDropdown({
    selectedWallet,
    defaultAccountId,
    includeSubAccounts: true,
  });

  const tabs: ITabs = useMemo(() => {
    const allTabs = [
      {
        name: lang.strings.send.aside.tabs.source,
        dialogs: [<SelectionDialog />],
      },
      {
        name: lang.strings.send.aside.tabs.recipient,
        dialogs: [<Recipient />],
      },
      {
        name: lang.strings.send.aside.tabs.summary,
        dialogs: [<SummaryDialog />],
      },
      {
        name: lang.strings.send.aside.tabs.x1vault,
        dialogs: [<DeviceAction />],
      },
      {
        name: lang.strings.send.aside.tabs.confirm,
        dialogs: [<LoaderDialog />],
      },
      {
        name: '',
        dialogs: [<FinalMessage />],
        dontShowOnMilestone: true,
      },
    ];
    if (source === SendFlowSource.SWAP) {
      return allTabs.filter(
        t => t.name !== lang.strings.send.aside.tabs.summary,
      );
    }
    return allTabs;
  }, [lang]);

  useEffect(() => {
    if (disableAccountSelection || skipAccountSelection) goTo(1, 0);
  }, []);

  if (storeTransactionId) {
    useEffect(() => {
      if (storedTransaction?.__id) {
        storeTransactionId(storedTransaction.__id);
      }
    }, [storedTransaction]);
  }

  useEffect(() => {
    if (signedTransaction) {
      if (
        !isWalletConnectRequest ||
        callRequestData?.method ===
          WalletConnectCallRequestMethodMap.ETH_SEND_TXN
      )
        broadcast();

      if (
        isWalletConnectRequest &&
        callRequestData?.method ===
          WalletConnectCallRequestMethodMap.ETH_SIGN_TXN
      ) {
        approveCallRequest(signedTransaction);
        onClose(true);
      }
    }
  }, [signedTransaction]);

  useEffect(() => {
    resetInputStates();
  }, [selectedAccount?.__id, selectedWallet?.__id]);

  const resetStates = () => {
    setSignedTransaction(undefined);
    setStoredTransaction(undefined);
    setTransactionLink(undefined);
    setError(undefined);
    setDeviceEvents({});
  };

  const resetInputStates = () => {
    setTransaction(undefined);
    coinSupport.current = undefined;
  };

  const cleanUp = () => {
    if (flowSubscription.current) {
      flowSubscription.current.unsubscribe();
      flowSubscription.current = undefined;
    }
  };

  const onClose = async (skipRejection?: boolean) => {
    cleanUp();
    cleanUpPrivateSend();
    if (!skipRejection && isWalletConnectRequest) rejectCallRequest();
    if (injectedOnClose) injectedOnClose();
    dispatch(closeDialog('sendDialog'));
  };

  const onRetry = () => {
    analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_CANCELLED, {
      action: 'retry',
      step: 'send_flow',
    });
    // The send was prepared for the old Zcash branch id: start it again
    const isZcashUpgrade = error?.code === ZcashErrorType.NETWORK_UPGRADED;
    resetStates();
    cleanUpPrivateSend();
    if (discardPrivateSendOrder()) resetInputStates();
    if (isZcashUpgrade) resetInputStates();
    goTo(1, 0);

    // A prepared transaction with an expiry can't be reused, prepare it again
    // with the same inputs to get a new one
    if (cantonValidTill && transactionRef.current) {
      prepare(transactionRef.current);
    }
  };

  // Zcash errors that have their own dialog text and buttons
  const mapZcashError = (e?: any) => {
    if (!e?.isZcashError) return e;
    const isUpgrade = e.code === ZcashErrorType.NETWORK_UPGRADED;
    const { networkUpgraded, buildFailed } = lang.strings.zcash.errors;
    return {
      isCustomError: true,
      message: e.message,
      code: e.code,
      custom: {
        heading: isUpgrade ? networkUpgraded.heading : buildFailed.heading,
        subtext: isUpgrade ? undefined : buildFailed.subtext,
        details: {
          iconName: ErrorIconNameMap.default,
          // Network upgraded: Retry alone, it starts the send again (onRetry)
          action: {
            name: isUpgrade
              ? ErrorActionMap.retry
              : ErrorActionMap.retryWithReport,
          },
        },
      },
    };
  };

  const onError = (rawError?: any) => {
    const e = mapZcashError(rawError);
    analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_FAILED, {
      error: e?.message || 'Unknown error',
      step: 'send_flow_error',
    });
    cleanUp();
    cleanUpPrivateSend();
    setError(e);
    if (injectedOnError) injectedOnError(e);
  };

  const getCurrentCoinSupport = () => {
    if (!selectedAccount) throw new Error('No account selected');
    if (!coinSupport.current)
      coinSupport.current = getCoinSupport(selectedAccount.familyId);
    return coinSupport.current;
  };

  const broadcast = async () => {
    const txn = transactionRef.current;
    if (!txn || !signedTransaction) {
      logger.warn('Transaction not ready');
      return;
    }

    try {
      const storedTxn = await getCurrentCoinSupport().broadcastTransaction({
        db: getDB(),
        signedTransaction,
        transaction: txn,
        keyDB: getKeyDB(),
      });

      if (storedTxn && isPrivateSend && privateOrder && privateFinalRecipient) {
        try {
          const now = Date.now();
          await getDB().transaction.update(
            { __id: storedTxn.__id },
            {
              isPrivateSend: true,
              privateSendData: {
                houdiniId: privateOrder.id,
                providerUrl: toHttpsUrl(privateOrder.providerUrl),
                status: 'waiting',
                finalRecipient: privateFinalRecipient,
                depositAddress: privateOrder.exchangeAddress,
                sentAmount: privateOrder.amount,
                expectedAmountOut: privateOrder.expectedAmountOut,
                createdAt: now,
                updatedAt: now,
              },
            },
          );
        } catch (e) {
          logger.error('Failed to save private send details');
          logger.error(e);
        }
      }

      if (storedTxn) {
        if (isWalletConnectRequest) {
          approveCallRequest(storedTxn.hash);
          onClose(true);
          return;
        }
        setStoredTransaction(storedTxn);
        setTransactionLink(
          getCurrentCoinSupport().getExplorerLink({ transaction: storedTxn }),
        );
      }

      if (
        (!storedTxn && selectedAccount) ||
        selectedAccount?.familyId === coinFamiliesMap.canton
      ) {
        dispatch(
          syncAccounts({
            accounts: [selectedAccount],
            currency: currentCurrency,
          }),
        );
      }

      onNext();
    } catch (e: any) {
      logger.error(JSON.stringify(e));

      const broadcastError = new ServerError(
        ServerErrorType.TRANSACTION_BROADCAST_FAILED,
        undefined,
        {
          advanceText: e?.message,
        },
      );
      onError(broadcastError);
    }
  };

  const fillPrefillDetails = (initTransaction: IPreparedTransaction) => {
    const prefilledTransaction = structuredClone(initTransaction);

    prefilledTransaction.userInputs.outputs.push({
      address: '',
      amount: '',
      remarks: '',
    });

    if (
      prefillDetails?.address &&
      prefilledTransaction.userInputs.outputs.length > 0
    ) {
      prefilledTransaction.userInputs.outputs[0].address =
        prefillDetails.address;
    }
    if (prefillDetails?.amount && selectedAccount) {
      const convertedAmount = convertToUnit({
        amount: prefillDetails.amount,
        coinId: selectedAccount.parentAssetId,
        assetId: selectedAccount.assetId,
        fromUnitAbbr:
          selectedAccount.unit ??
          getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
            .abbr,
        toUnitAbbr: getZeroUnit(
          selectedAccount.parentAssetId,
          selectedAccount.assetId,
        ).abbr,
      });
      prefilledTransaction.userInputs.outputs[0].amount =
        convertedAmount.amount;
    }
    if (prefillDetails?.extraInput && selectedAccount) {
      prefilledTransaction.userInputs = fillExtraInput(
        selectedAccount.familyId as CoinFamily,
        prefilledTransaction,
        prefillDetails.extraInput ?? '',
      );
    }

    return prefilledTransaction;
  };

  const initialize = async () => {
    logger.info('Initializing send transaction');
    if (transaction !== undefined) return;

    try {
      let initTransaction = await getCurrentCoinSupport().initializeTransaction(
        {
          db: getDB(),
          accountId: selectedAccount?.__id ?? '',
          keyDB: getKeyDB(),
        },
      );
      if (prefillDetails) {
        initTransaction = fillPrefillDetails(initTransaction);
      }
      setTransaction(initTransaction);

      if (txnData) {
        const txn = initTransaction as IPreparedEvmTransaction;
        txn.userInputs.outputs.push({ address: '', amount: '0' });
        if (txnData.to) txn.userInputs.outputs[0].address = txnData.to;
        if (txnData.value) txn.userInputs.outputs[0].amount = txnData.value;
        if (txnData.data) txn.computedData.data = txnData.data;
        if (txnData.nonce) txn.userInputs.nonce = txnData.nonce;
        if (txnData.gasPrice) txn.userInputs.gasPrice = txnData.gasPrice;
        if (txnData.gasLimit) txn.userInputs.gasLimit = txnData.gasLimit;
        if (txnData.gas) txn.userInputs.gasLimit = txnData.gas;
        if (txnData.remarks)
          txn.userInputs.outputs[0].remarks = txnData.remarks;
        await prepare(txn);
      }
    } catch (e: any) {
      onError(e);
    }
  };

  const getDefaultGasLimit = () =>
    txnData?.gasLimit ??
    txnData?.gas ??
    (transaction as IPreparedEvmTransaction).computedData.gasLimitEstimate;

  const [isPreparingTxn, setPreparingTxn] = useState(false);
  const prepare = async (txn: IPreparedTransaction) => {
    logger.info('Preparing send transaction');

    let preparedTransaction: IPreparedTransaction | undefined;
    try {
      setPreparingTxn(true);
      preparedTransaction = await getCurrentCoinSupport().prepareTransaction({
        accountId: selectedAccount?.__id ?? '',
        db: getDB(),
        txn,
        keyDB: getKeyDB(),
      });

      setTransaction(structuredClone(preparedTransaction));
    } catch (e: any) {
      onError(e);
    } finally {
      setPreparingTxn(false);
    }

    return preparedTransaction;
  };

  const getFlowObserver = (
    onEnd: () => void,
  ): Observer<ISignTransactionEvent<any>> => ({
    next: payload => {
      if (payload.device) setDeviceEvents({ ...payload.device.events });
      if (payload.transaction) setSignedTransaction(payload.transaction);
    },
    error: err => {
      analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_FAILED, {
        error: err.message || 'Unknown error',
        step: 'send_flow',
      });

      onEnd();
      onError(err);
    },
    complete: () => {
      analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_ATTEMPTED_SIGNING, {
        action: 'signing_completed',
      });

      cleanUp();
      onEnd();
    },
  });

  const startFlow = async () => {
    const txn = transactionRef.current;
    logger.info('Starting send transaction');

    if (!connection?.connection || !txn) {
      return;
    }

    analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_FLOW_STARTED, {
      assetId: selectedAccount?.assetId,
      parentAssetId: selectedAccount?.parentAssetId,
      source: source === SendFlowSource.SWAP ? 'swap' : 'default',
    });

    try {
      resetStates();
      cleanUp();
      // A public send must never inherit a private send's open exchange flow
      if (!isPrivateSend) await cleanUpPrivateSend();

      const taskId = lodash.uniqueId('task-');

      await deviceLock.acquire(connection.device, taskId);

      const onEnd = () => {
        deviceLock.release(connection.device, taskId);
      };
      releaseFlowLock.current = onEnd;

      const deviceConnection = connection.connection;
      flowSubscription.current = getCurrentCoinSupport()
        .signTransaction({
          connection: deviceConnection,
          db: getDB(),
          transaction: txn,
        })
        .subscribe(getFlowObserver(onEnd));
    } catch (e) {
      onError(e);
    }
  };

  const prepareAddressChanged = async (val: string) => {
    const txn = transactionRef.current;
    if (!txn) return;
    if (txn.userInputs.outputs.length > 0)
      txn.userInputs.outputs[0].address = val;
    else
      txn.userInputs.outputs = [
        {
          address: val,
          amount: '',
          remarks: '',
        },
      ];
    await prepare(txn);
  };

  const prepareAmountChanged = async (value: string) => {
    const txn = transactionRef.current;
    if (!selectedAccount || !txn) return;
    const convertedAmount = convertToUnit({
      amount: value,
      coinId: selectedAccount.parentAssetId,
      assetId: selectedAccount.assetId,
      fromUnitAbbr:
        selectedAccount.unit ??
        getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
          .abbr,
      toUnitAbbr: getZeroUnit(
        selectedAccount.parentAssetId,
        selectedAccount.assetId,
      ).abbr,
    });
    if (txn.userInputs.outputs.length > 0)
      txn.userInputs.outputs[0].amount = convertedAmount.amount;
    else
      txn.userInputs.outputs = [
        {
          address: '',
          amount: convertedAmount.amount,
          remarks: '',
        },
      ];
    await prepare(txn);
  };

  const prepareTransactionRemarks = async (remark: string) => {
    const txn = transactionRef.current;
    if (!txn) return;

    const trimmedRemark = remark.trim();

    if (txn.userInputs.outputs.length > 0) {
      txn.userInputs.outputs[0].remarks = trimmedRemark;
    } else {
      txn.userInputs.outputs = [
        {
          address: '',
          amount: '',
          remarks: trimmedRemark,
        },
      ];
    }
    setTransaction(structuredClone(txn));
  };

  const prepareSendMax = async (state: boolean) => {
    const txn = transactionRef.current;
    if (!selectedAccount || !txn) return '';

    txn.userInputs.isSendAll = state;
    const preparedTransaction = await prepare(txn);

    const outputAmount =
      preparedTransaction?.userInputs.outputs[0].amount ?? '0';
    const convertedAmount = convertToUnit({
      amount: outputAmount,
      coinId: selectedAccount.parentAssetId,
      assetId: selectedAccount.assetId,
      toUnitAbbr:
        selectedAccount.unit ??
        getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
          .abbr,
      fromUnitAbbr: getZeroUnit(
        selectedAccount.parentAssetId,
        selectedAccount.assetId,
      ).abbr,
    });
    return formatDisplayAmount(convertedAmount.amount).complete;
  };

  const prepareDestinationTag = async (tag: number) => {
    const txn = transactionRef.current as IPreparedXrpTransaction;
    if (!txn) return;

    const valueToSet = tag < 0 ? undefined : tag;
    if (txn.userInputs.outputs.length > 0) {
      txn.userInputs.outputs[0].destinationTag = valueToSet;
    } else {
      txn.userInputs.outputs = [
        {
          address: '',
          amount: '',
          destinationTag: valueToSet,
        },
      ];
    }
    await prepare(txn);
  };

  const prepareMemo = async (memo: string) => {
    if (!selectedAccount) return;

    if (selectedAccount.familyId === coinFamiliesMap.icp) {
      const txn = transactionRef.current as IPreparedIcpTransaction;
      if (!txn) return;

      const valueToSet = new BigNumber(memo).isLessThan(0) ? undefined : memo;
      if (txn.userInputs.outputs.length > 0) {
        txn.userInputs.outputs[0].memo = valueToSet;
      } else {
        txn.userInputs.outputs = [
          {
            address: '',
            amount: '',
            memo: valueToSet,
          },
        ];
      }
      await prepare(txn);
    }
  };

  const prepareStellarMemo = async (memo: IStellarMemo) => {
    const txn = transactionRef.current as IPreparedStellarTransaction;
    if (!txn) return;

    const { type, value } = memo;

    if (txn.userInputs.outputs.length > 0) {
      txn.userInputs.outputs[0].memo = {
        type,
        value: type === IStellarMemoType.NONE ? undefined : value,
      };
    } else {
      txn.userInputs.outputs = [
        {
          address: '',
          amount: '',
          memo: {
            type,
            value: type === IStellarMemoType.NONE ? undefined : value,
          },
        },
      ];
    }
    await prepare(txn);
  };

  const prepareZcashMemo = async (memo: string) => {
    const txn = transactionRef.current as IPreparedZcashTransaction;
    if (!txn) return;

    const value = memo || undefined;
    if (txn.userInputs.outputs.length > 0) {
      txn.userInputs.outputs[0].memo = value;
    } else {
      txn.userInputs.outputs = [{ address: '', amount: '', memo: value }];
    }
    await prepare(txn);
  };

  const prepareCantonMemo = async (memo: string) => {
    const txn = transactionRef.current as IPreparedCantonTransaction;
    if (!txn) return;

    if (txn.userInputs.outputs.length > 0) {
      txn.userInputs.outputs[0].memo = memo;
    } else {
      txn.userInputs.outputs = [
        {
          address: '',
          amount: '',
          memo,
        },
      ];
    }
    await prepare(txn);
  };

  const prepareCantonExpiry = async (expiry: ICantonTransactionExpiryInput) => {
    const txn = transactionRef.current as IPreparedCantonTransaction;
    if (!txn) return;

    if (txn.userInputs.outputs.length > 0) {
      txn.userInputs.outputs[0].expiry = expiry;
    } else {
      txn.userInputs.outputs = [
        {
          address: '',
          amount: '',
          expiry,
        },
      ];
    }
    await prepare(txn);
  };

  const priceConverter = (val: string, invert?: boolean) => {
    const coinPrice = priceInfos.find(
      p => p.assetId === selectedAccount?.assetId,
    );

    if (!coinPrice) return '';

    let result = new BigNumber(val);

    if (invert) result = result.dividedBy(coinPrice.latestPrice);
    else result = result.multipliedBy(coinPrice.latestPrice);

    if (result.isNaN()) return '';
    return invert
      ? formatDisplayAmount(result).complete
      : formatDisplayPrice(result, currentCurrency);
  };

  const updateUserInputs = (count: number) => {
    const txn = transactionRef.current;
    if (!txn) return;
    const { length } = txn.userInputs.outputs;
    if (length > count) {
      txn.userInputs.outputs.splice(count, 1);
    } else if (length < count) {
      for (let i = length; i < count; i += 1)
        txn.userInputs.outputs.push({
          address: '',
          amount: '',
          remarks: '',
        });
    }
    setTransaction(txn);
  };
  const getBitcoinFeeAmount = (txn: IPreparedTransaction | undefined) => {
    // return '0' in error scenarios because BigNumber cannot handle empty string
    if (!txn) return '0';
    const { computedData } = txn as IPreparedBtcTransaction;
    return computedData.fee.toString() || '0';
  };

  const getEvmFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedEvmTransaction;
    return computedData.fee || '0';
  };

  const getSolanaFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedSolanaTransaction;
    return computedData.fees || '0';
  };

  const getTronFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedTronTransaction;
    return computedData.fee || '0';
  };

  const getXrpFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedXrpTransaction;
    return computedData.fees || '0';
  };

  const getStarknetFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedStarknetTransaction;
    return computedData.feeData.suggestedMaxFee || '0';
  };

  const getIcpFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedIcpTransaction;
    return computedData.fees || '0';
  };

  const getStellarFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedStellarTransaction;
    return computedData.fees || '0';
  };

  const getSiaFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedSiaTransaction;
    return computedData.fees || '0';
  };

  const getCantonFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedCantonTransaction;
    return computedData.fees || '0';
  };

  const getZcashFeeAmount = (txn: IPreparedTransaction | undefined) => {
    if (!txn) return '0';
    const { computedData } = txn as IPreparedZcashTransaction;
    return computedData.fee?.toString() || '0';
  };

  const computedFeeMap: Record<
    CoinFamily,
    (txn: IPreparedTransaction | undefined) => string
  > = {
    bitcoin: getBitcoinFeeAmount,
    evm: getEvmFeeAmount,
    near: () => '0',
    solana: getSolanaFeeAmount,
    tron: getTronFeeAmount,
    xrp: getXrpFeeAmount,
    starknet: getStarknetFeeAmount,
    icp: getIcpFeeAmount,
    stellar: getStellarFeeAmount,
    sia: getSiaFeeAmount,
    canton: getCantonFeeAmount,
    zcash: getZcashFeeAmount,
  };

  const getComputedFee = (coinFamily: CoinFamily, txn?: IPreparedTransaction) =>
    computedFeeMap[coinFamily](txn);

  const fillExtraInput = (
    familyId: CoinFamily,
    initTransaction: IPreparedTransaction,
    data: string,
  ) => {
    const { userInputs } = initTransaction;
    if (familyId === coinFamiliesMap.xrp) {
      (
        userInputs.outputs[0] as unknown as IPreparedXrpTransactionOutput
      ).destinationTag = parseInt(data, 10);
    } else if (familyId === coinFamiliesMap.stellar) {
      const memo: IStellarMemo = {
        type: data.match(/^[0-9]+$/)
          ? IStellarMemoType.ID
          : IStellarMemoType.TEXT,
        value: data,
      };
      (
        userInputs.outputs[0] as unknown as IPreparedStellarTransactionOutput
      ).memo = memo;
    } else if (familyId === coinFamiliesMap.canton) {
      (
        userInputs.outputs[0] as unknown as IPreparedCantonTransactionOutput
      ).memo = data;
    }
    return userInputs;
  };

  const {
    onNext,
    onPrevious,
    goTo,
    currentTab,
    currentDialog,
    isDeviceRequired,
  } = useTabsAndDialogs({
    deviceRequiredDialogsMap,
    tabs,
    dialogName: 'sendDialog',
  });

  // Private send is only offered in the regular send flow (not swap, wallet
  // connect or prefilled/dapp transactions)
  const isPrivateSendAvailable =
    source === SendFlowSource.DEFAULT && !isWalletConnectRequest && !txnData;

  const {
    isPrivateSend,
    setIsPrivateSend,
    privateSendInfoMode,
    setPrivateSendInfoMode,
    isPrivateSendSupported,
    privateEstimate,
    privateEstimateError,
    privateErrorMin,
    privateLimits,
    privateErrorMax,
    isEstimatingPrivateSend,
    canContinuePrivateSend,
    privateOrder,
    privateFinalRecipient,
    privateStep,
    privateDefaultUnit,
    startPrivateSendVerification,
    cleanUpPrivateSend,
    discardPrivateSendOrder,
    verifyPrivateSendSupport,
  } = usePrivateSend({
    selectedAccount,
    transaction,
    transactionRef,
    prepare,
    startSigning: startFlow,
    applyDepositTag: fillExtraInput,
    onError,
    enabled: isPrivateSendAvailable,
  });

  // Some Canton instruments (eg. aSOL) must be broadcast within a short time of
  // being prepared, for which the server returns `validTill` with the prepared
  // transaction. Not needed once the transaction is signed.
  const cantonValidTill =
    selectedAccount?.familyId === coinFamiliesMap.canton
      ? (transaction as IPreparedCantonTransaction | undefined)?.computedData
          ?.preparedTransaction?.validTill
      : undefined;

  const onCantonTransactionExpired = () => {
    // Already failed, signed (being broadcast or done), or a new one is being
    // prepared which will come with a new validTill
    if (error || signedTransaction || isPreparingTxn) return;

    // Still entering the details, quietly prepare a new one with the same
    // inputs, the user can carry on without noticing
    if (currentTab === RECIPIENT_TAB_INDEX && transactionRef.current) {
      logger.info('Canton transaction expired, preparing a new one');
      prepare(transactionRef.current);
      return;
    }

    logger.info('Canton transaction expired');
    // Stops listening to the device and aborts the sign flow on it
    cleanUp();
    releaseFlowLock.current?.();
    releaseFlowLock.current = undefined;
    onError(
      createCustomError(
        lang.strings.send.timeoutError.title,
        lang.strings.send.timeoutError.description,
      ),
    );
  };

  // Swap: the exchange's expiry, handled by the swap flow. Canton: expiry of
  // the prepared transaction, handled here.
  let timerValidTill = signedTransaction ? undefined : cantonValidTill;
  if (source === SendFlowSource.SWAP) timerValidTill = validTill;
  const { minutes: timerMinutes, seconds: timerSeconds } = useValidTillTimer(
    timerValidTill,
    source === SendFlowSource.SWAP ? undefined : onCantonTransactionExpired,
  );
  const timer = timerValidTill
    ? { minutes: timerMinutes, seconds: timerSeconds }
    : undefined;

  const getOutputError = useCallback(
    (index: number) => {
      if (transaction?.validation.outputs[index] === false) {
        let { error: validationError } = lang.strings.send.recipient.recipient;

        if (selectedAccount?.familyId === coinFamiliesMap.zcash) {
          const kind = getRecipientKind(
            transaction.userInputs.outputs[index]?.address ?? '',
          );
          if (kind === 'unsupportedUnified')
            validationError = lang.strings.zcash.unsupportedUnifiedAddress;
          if (kind === 'unsupportedType')
            validationError = lang.strings.zcash.unsupportedAddressType;
        }

        if (selectedAccount?.familyId === coinFamiliesMap.icp) {
          const isIcpToken = selectedAccount.type === AccountTypeMap.subAccount;
          validationError = isIcpToken
            ? lang.strings.send.recipient.icpPrincipalIdRecipient.error
            : lang.strings.send.recipient.icpAccountIdRecipient.error;
        }

        return validationError;
      }

      if (transaction?.validation.ownOutputAddressNotAllowed[index]) {
        let { ownAddress: ownAddressError } =
          lang.strings.send.recipient.recipient;

        if (selectedAccount?.familyId === coinFamiliesMap.icp) {
          const isIcpToken = selectedAccount.type === AccountTypeMap.subAccount;
          ownAddressError = isIcpToken
            ? lang.strings.send.recipient.icpPrincipalIdRecipient.ownAddress
            : lang.strings.send.recipient.icpAccountIdRecipient.ownAddress;
        }

        return ownAddressError;
      }

      return '';
    },
    [transaction, lang],
  );

  const getBtcAmountError = useCallback(
    (index: number) => {
      const btcValidation =
        transaction?.validation as IPreparedBtcTransaction['validation'];

      return btcValidation?.isNotOverDustThreshold?.[index]
        ? lang.strings.send.recipient.amount.notOverDustThreshold
        : '';
    },
    [transaction, lang],
  );

  const getXrpAmountError = useCallback(() => {
    const xrpValidation =
      transaction?.validation as IPreparedXrpTransaction['validation'];

    if (xrpValidation.isBalanceBelowXrpReserve && selectedAccount) {
      const reserveBalance = selectedAccount.spendableBalance
        ? new BigNumber(selectedAccount.balance)
            .minus(selectedAccount.spendableBalance)
            .toString()
        : '1000000'; // 1 XRP

      const { amount: _amount, unit } = getParsedAmount({
        coinId: selectedAccount.parentAssetId,
        assetId: selectedAccount.assetId,
        unitAbbr:
          selectedAccount.unit ??
          getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
            .abbr,
        amount: reserveBalance,
      });

      return parseLangTemplate(
        lang.strings.send.recipient.amount.balanceBelowReserveBalance,
        { amount: _amount, unit: unit.abbr },
      );
    }

    if (xrpValidation.isAmountBelowXrpReserve && selectedAccount) {
      const reserveBalance = (transaction as IPreparedXrpTransaction).staticData
        .reserveBaseBalance;

      const { amount: _amount, unit } = getParsedAmount({
        coinId: selectedAccount.parentAssetId,
        assetId: selectedAccount.assetId,
        unitAbbr:
          selectedAccount.unit ??
          getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
            .abbr,
        amount: reserveBalance,
      });

      return parseLangTemplate(
        lang.strings.send.recipient.amount.amountBelowReserveBalance,
        { amount: _amount, unit: unit.abbr },
      );
    }

    return '';
  }, [transaction, lang, selectedAccount]);

  const getStellarAmountError = useCallback(() => {
    const stellarValidation =
      transaction?.validation as IPreparedStellarTransaction['validation'];

    if (stellarValidation.isBalanceBelowStellarReserve && selectedAccount) {
      const reserveBalance = selectedAccount.spendableBalance
        ? new BigNumber(selectedAccount.balance)
            .minus(selectedAccount.spendableBalance)
            .toString()
        : '10000000'; // 1 XLM

      const { amount: _amount, unit } = getParsedAmount({
        coinId: selectedAccount.parentAssetId,
        assetId: selectedAccount.assetId,
        unitAbbr:
          selectedAccount.unit ??
          getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
            .abbr,
        amount: reserveBalance,
      });

      return parseLangTemplate(
        lang.strings.send.recipient.amount.balanceBelowReserveBalance,
        { amount: _amount, unit: unit.abbr },
      );
    }

    if (stellarValidation.isAmountBelowStellarReserve && selectedAccount) {
      const reserveBalance = (transaction as IPreparedStellarTransaction)
        .staticData.reserveBaseBalance;

      const { amount: _amount, unit } = getParsedAmount({
        coinId: selectedAccount.parentAssetId,
        assetId: selectedAccount.assetId,
        unitAbbr:
          selectedAccount.unit ??
          getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
            .abbr,
        amount: reserveBalance,
      });

      return parseLangTemplate(
        lang.strings.send.recipient.amount.amountBelowReserveBalance,
        { amount: _amount, unit: unit.abbr },
      );
    }

    return '';
  }, [transaction, lang, selectedAccount]);

  const getSolanaAmountError = useCallback(() => {
    const solanaValidation =
      transaction?.validation as IPreparedSolanaTransaction['validation'];

    if (solanaValidation.isAmountBelowRentExempt && selectedAccount) {
      const { rentExempt } = (transaction as IPreparedSolanaTransaction)
        .staticData;

      const { amount: _amount, unit } = getParsedAmount({
        coinId: selectedAccount.parentAssetId,
        assetId: selectedAccount.assetId,
        unitAbbr:
          selectedAccount.unit ??
          getDefaultUnit(selectedAccount.parentAssetId, selectedAccount.assetId)
            .abbr,
        amount: rentExempt,
      });

      return parseLangTemplate(
        lang.strings.send.recipient.amount.amountBelowReserveBalance,
        { amount: _amount, unit: unit.abbr },
      );
    }

    return '';
  }, [transaction, lang, selectedAccount]);

  const getSiaAmountError = useCallback(
    () => '',
    [transaction, lang, selectedAccount],
  );

  const getAmountError = useCallback(
    (index: number) => {
      if (transaction?.validation.zeroAmountNotAllowed) {
        return lang.strings.send.recipient.amount.zeroAmount;
      }

      if (transaction?.validation.hasEnoughBalance === false) {
        return lang.strings.send.recipient.amount.error;
      }

      const btcAmountError = getBtcAmountError(index);
      if (btcAmountError !== '') {
        return btcAmountError;
      }

      const xrpAmountError = getXrpAmountError();
      if (xrpAmountError !== '') {
        return xrpAmountError;
      }

      const solanaAmountError = getSolanaAmountError();
      if (solanaAmountError !== '') {
        return solanaAmountError;
      }

      const stellarAmountError = getStellarAmountError();
      if (stellarAmountError !== '') {
        return stellarAmountError;
      }

      const siaAmountError = getSiaAmountError();
      if (siaAmountError !== '') {
        return siaAmountError;
      }

      return '';
    },
    [
      transaction,
      lang,
      getXrpAmountError,
      getSolanaAmountError,
      getStellarAmountError,
      getSiaAmountError,
    ],
  );

  const getDestinationTagError = useCallback(() => {
    if (
      (transaction?.validation as IPreparedXrpTransaction['validation'])
        ?.isInvalidDestinationTag
    ) {
      return lang.strings.send.recipient.destinationTag.error;
    }

    return '';
  }, [transaction, lang]);

  const getMemoError = useCallback(() => {
    if (
      (transaction?.validation as IPreparedZcashTransaction['validation'])
        ?.isMemoTooLong
    ) {
      return lang.strings.zcash.memo.error;
    }
    if (
      (transaction?.validation as IPreparedStellarTransaction['validation'])
        ?.isInvalidMemo
    ) {
      return lang.strings.send.recipient.stellarMemo.error;
    }
    return '';
  }, [transaction, lang]);

  const onSelectionDialogNext = useCallback(async () => {
    if (
      selectedAccount &&
      selectedAccount.familyId === coinFamiliesMap.starknet
    ) {
      const currentCoinSupport = getCurrentCoinSupport() as StarknetSupport;
      const isAccountDeployed = await currentCoinSupport.isAccountDeployed({
        address: selectedAccount.xpubOrAddress,
        coinId: selectedAccount.familyId,
      });
      if (!isAccountDeployed) {
        dispatch(
          openDeployAccountDialog({
            account: selectedAccount,
            wallet: selectedWallet,
            sendTxnData: txnData,
            isWalletConnectRequest,
          }),
        );
        return onClose(true);
      }
    }
    verifyPrivateSendSupport().catch(supportError => {
      logger.warn('Private send: support check failed');
      logger.warn(supportError);
    });
    return onNext();
  }, [
    onNext,
    selectedAccount,
    txnData,
    isWalletConnectRequest,
    verifyPrivateSendSupport,
  ]);

  const ctx = useMemoReturn({
    source,
    defaultWalletId,
    defaultAccountId,
    onNext,
    onSelectionDialogNext,
    onPrevious,
    tabs,
    goTo,
    onClose,
    currentTab,
    currentDialog,
    isDeviceRequired,
    selectedWallet,
    setSelectedWallet,
    handleWalletChange,
    walletDropdownList,
    selectedAccount,
    selectedAccountParent,
    setSelectedAccount,
    handleAccountChange,
    accountDropdownList,
    transaction,
    transactionRef,
    setTransaction,
    initialize,
    prepare,
    error,
    onRetry,
    deviceEvents,
    startFlow,
    storedTransaction,
    transactionLink,
    prepareAddressChanged,
    prepareAmountChanged,
    prepareTransactionRemarks,
    prepareSendMax,
    prepareDestinationTag,
    prepareMemo,
    prepareStellarMemo,
    prepareCantonMemo,
    prepareZcashMemo,
    prepareCantonExpiry,
    priceConverter,
    updateUserInputs,
    isAccountSelectionDisabled: disableAccountSelection,
    getDefaultGasLimit,
    getComputedFee,
    getOutputError,
    getAmountError,
    getDestinationTagError,
    getMemoError,
    isPreparingTxn,
    validTill,
    providerName,
    isPrivateSendAvailable,
    isPrivateSend,
    setIsPrivateSend,
    privateSendInfoMode,
    setPrivateSendInfoMode,
    isPrivateSendSupported,
    privateEstimate,
    privateEstimateError,
    privateErrorMin,
    privateLimits,
    privateErrorMax,
    isEstimatingPrivateSend,
    canContinuePrivateSend,
    privateOrder,
    privateFinalRecipient,
    privateStep,
    privateDefaultUnit,
    startPrivateSendVerification,
    timer,
  });

  return (
    <SendDialogContext.Provider value={ctx}>
      {children}
    </SendDialogContext.Provider>
  );
};

export function useSendDialog(): SendDialogContextInterface {
  return useContext(SendDialogContext);
}

SendDialogProvider.defaultProps = {
  walletId: undefined,
  accountId: undefined,
  txnData: undefined,
  disableAccountSelection: undefined,
  isWalletConnectRequest: undefined,
  skipAccountSelection: undefined,
  prefillDetails: undefined,
  storeTransactionId: undefined,
  onClose: undefined,
  source: SendFlowSource.DEFAULT,
  onError: undefined,
  validTill: undefined,
  providerName: undefined,
};
