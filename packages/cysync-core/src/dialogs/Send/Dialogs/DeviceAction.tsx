import { IPreparedCantonTransaction } from '@cypherock/coin-support-canton';
import { IPreparedEvmTransaction } from '@cypherock/coin-support-evm';
import { SignTransactionDeviceEvent } from '@cypherock/coin-support-interfaces';
import { getDefaultUnit, getParsedAmount } from '@cypherock/coin-support-utils';
import { IPreparedZcashTransaction } from '@cypherock/coin-support-zcash';
import {
  EvmIdMap,
  IEvmCoinInfo,
  coinFamiliesMap,
  coinList,
} from '@cypherock/coins';
import {
  LangDisplay,
  DialogBox,
  DialogBoxBody,
  Typography,
  Container,
  LeanBoxContainer,
  LeanBox,
  Throbber,
  LeanBoxProps,
  ArrowRightIcon,
  Check,
  VerifyAmountDeviceGraphics,
  MessageBox,
} from '@cypherock/cysync-ui';
import { AccountTypeMap } from '@cypherock/db-interfaces';
import React, { useEffect, useMemo } from 'react';

import { CoinIcon } from '~/components';
import { analyticsService, ANALYTICS_EVENTS } from '~/services/analytics';
import { selectLanguage, useAppSelector } from '~/store';

import { useSendDialog } from '../context';

const checkIconComponent = <Check width={15} height={12} />;
const throbberComponent = <Throbber size={15} strokeWidth={2} />;
const rightArrowIcon = <ArrowRightIcon />;

export const DeviceAction: React.FC = () => {
  const lang = useAppSelector(selectLanguage);

  const {
    onNext,
    deviceEvents,
    selectedWallet,
    selectedAccount,
    startFlow,
    transaction,
    isPrivateSend,
    privateStep,
    startPrivateSendVerification,
  } = useSendDialog();

  const assetName = useMemo(() => {
    if (!selectedAccount) return '';
    let asset = coinList[selectedAccount.parentAssetId];
    if (selectedAccount.type === AccountTypeMap.subAccount)
      asset = (asset as IEvmCoinInfo).tokens[selectedAccount.assetId];
    return asset.name;
  }, [selectedAccount]);

  useEffect(() => {
    if (deviceEvents[SignTransactionDeviceEvent.CARD_TAPPED]) {
      analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_ATTEMPTED_SIGNING, {
        action: 'card_tapped',
      });
      onNext();
    }
  }, [deviceEvents]);

  useEffect(() => {
    analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_DEVICE_ACTION_STARTED, {
      assetId: selectedAccount?.assetId,
      hasPassphrase: selectedWallet?.hasPassphrase,
      hasPin: selectedWallet?.hasPin,
    });
    if (isPrivateSend) startPrivateSendVerification();
    else startFlow();
  }, []);

  const getDeviceEventIcon = (
    loadingEvent: SignTransactionDeviceEvent,
    completedEvent: SignTransactionDeviceEvent,
  ) => {
    if (deviceEvents[completedEvent]) return checkIconComponent;
    if (deviceEvents[loadingEvent]) return throbberComponent;

    return undefined;
  };

  const getPrivateIcon = (index: number) => {
    const current = (
      { verifying: 0, creating: 1, storing: 1, done: 2 } as Record<
        string,
        number
      >
    )[privateStep];
    if (current === undefined) return undefined;
    if (current > index) return checkIconComponent;
    if (current === index) return throbberComponent;
    return undefined;
  };

  const actionsList = React.useMemo<LeanBoxProps[]>(() => {
    const privateActions: LeanBoxProps[] = isPrivateSend
      ? [
          {
            id: 'private-1',
            text: lang.strings.send.privateSend.verify.actions.verifyRecipient,
            leftImage: rightArrowIcon,
            rightImage: getPrivateIcon(0),
          },
          {
            id: 'private-2',
            text: lang.strings.send.privateSend.verify.actions.createOrder,
            leftImage: rightArrowIcon,
            rightImage: getPrivateIcon(1),
          },
        ]
      : [];

    const actions: LeanBoxProps[] = [
      ...privateActions,
      {
        id: '1',
        text: lang.strings.send.x1Vault.actions.verifyCoin,
        leftImage: rightArrowIcon,
        rightImage: getDeviceEventIcon(
          SignTransactionDeviceEvent.INIT,
          SignTransactionDeviceEvent.CONFIRMED,
        ),
        altText: assetName,
        image: (
          <CoinIcon parentAssetId={selectedAccount?.parentAssetId ?? ''} />
        ),
      },
      {
        id: '4',
        leftImage: rightArrowIcon,
        text: isPrivateSend
          ? lang.strings.send.privateSend.verify.actions.verifyTransfer
          : lang.strings.send.x1Vault.actions.verifyDetails,
        rightImage: getDeviceEventIcon(
          SignTransactionDeviceEvent.CONFIRMED,
          SignTransactionDeviceEvent.VERIFIED,
        ),
      },
    ];

    if (selectedWallet?.hasPassphrase) {
      actions.push({
        id: '2',
        text: lang.strings.receive.x1Vault.actions.enterPassphrase,
        leftImage: rightArrowIcon,
        rightImage: getDeviceEventIcon(
          SignTransactionDeviceEvent.VERIFIED,
          SignTransactionDeviceEvent.PASSPHRASE_ENTERED,
        ),
      });
    }

    if (selectedWallet?.hasPin) {
      actions.push({
        id: '3',
        text: lang.strings.receive.x1Vault.actions.enterPin,
        leftImage: rightArrowIcon,
        rightImage: getDeviceEventIcon(
          selectedWallet.hasPassphrase
            ? SignTransactionDeviceEvent.PASSPHRASE_ENTERED
            : SignTransactionDeviceEvent.VERIFIED,
          SignTransactionDeviceEvent.CARD_TAPPED,
        ),
      });
    } else {
      actions.push({
        id: '3',
        text: lang.strings.receive.x1Vault.actions.tapCard,
        leftImage: rightArrowIcon,
        rightImage: getDeviceEventIcon(
          selectedWallet?.hasPassphrase
            ? SignTransactionDeviceEvent.PASSPHRASE_ENTERED
            : SignTransactionDeviceEvent.VERIFIED,
          SignTransactionDeviceEvent.CARD_TAPPED,
        ),
      });
    }

    return actions;
  }, [deviceEvents, privateStep, isPrivateSend]);

  const displayText = lang.strings.send.x1Vault;

  // Transaction which must be signed and broadcast before it expires (eg. aSOL)
  const hasTimeLimit =
    selectedAccount?.familyId === coinFamiliesMap.canton &&
    !!(transaction as IPreparedCantonTransaction | undefined)?.computedData
      ?.preparedTransaction?.validTill;

  const getL1Fee = () => {
    const account = selectedAccount;
    if (!account || !transaction) return `0`;
    const txn = transaction as IPreparedEvmTransaction;
    const { amount: _amount, unit } = getParsedAmount({
      coinId: account.parentAssetId,
      unitAbbr: getDefaultUnit(account.parentAssetId).abbr,
      amount: txn.computedData.l1Fee,
    });
    return `${_amount} ${unit.abbr}`;
  };
  const getMessageBoxes = () => {
    const messages: { text: string; variables?: any }[] = [];
    if (
      selectedAccount?.type === AccountTypeMap.subAccount &&
      selectedAccount.parentAssetId !== coinFamiliesMap.canton
    ) {
      messages.push({
        text: lang.strings.send.x1Vault.token.info,
        variables: {
          tokenName: assetName,
          parentCoinName: coinList[selectedAccount.parentAssetId].name,
          parentCoinUnit: getDefaultUnit(selectedAccount.parentAssetId).abbr,
        },
      });
    }

    const isShieldedZcashSend =
      selectedAccount?.familyId === coinFamiliesMap.zcash &&
      (transaction as IPreparedZcashTransaction | undefined)?.computedData
        .version === 6;

    if (
      selectedAccount?.parentAssetId === coinFamiliesMap.canton ||
      isShieldedZcashSend
    ) {
      messages.push({
        text: lang.strings.send.x1Vault.longProcess.info,
        variables: { assetName: coinList[selectedAccount.parentAssetId].name },
      });
    }

    if (selectedAccount?.parentAssetId === EvmIdMap.optimism) {
      messages.push({
        text: lang.strings.send.optimism.deviceAction,
        variables: { fee: getL1Fee() },
      });
    }
    return messages.map(message => (
      <MessageBox
        key={message.text}
        type="info"
        text={`${message.text} `}
        variables={message.variables}
      />
    ));
  };
  return (
    <DialogBox width={600}>
      <DialogBoxBody pt={4} pr={5} pb={4} pl={5}>
        <VerifyAmountDeviceGraphics />
        <Container display="flex" direction="column" gap={20} width="full">
          <Typography variant="h5" $textAlign="center">
            <LangDisplay text={displayText.title} />
          </Typography>
        </Container>
        <LeanBoxContainer>
          {actionsList.map(data => (
            <LeanBox
              key={data.id}
              leftImage={data.leftImage}
              rightImage={data.rightImage}
              text={data.text}
              image={data.image}
              altText={data.altText}
              id={data.id}
            />
          ))}
        </LeanBoxContainer>
        <Container display="flex" direction="column" gap={16} width="full">
          {getMessageBoxes()}
          <MessageBox
            type="warning"
            text={
              selectedAccount?.familyId === coinFamiliesMap.canton
                ? displayText.messageBox.partyIdWarning
                : displayText.messageBox.warning
            }
          />
          {hasTimeLimit && (
            <MessageBox
              type="warning"
              text={displayText.timeLimit.warning}
              variables={{ assetName }}
            />
          )}
        </Container>
      </DialogBoxBody>
    </DialogBox>
  );
};
