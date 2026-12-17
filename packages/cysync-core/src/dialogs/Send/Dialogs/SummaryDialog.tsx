import { IPreparedCantonTransaction } from '@cypherock/coin-support-canton';
import { IPreparedIcpTransaction } from '@cypherock/coin-support-icp';
import { IPreparedZcashTransaction } from '@cypherock/coin-support-zcash';
import {
  IPreparedStellarTransaction,
  IStellarMemoType,
} from '@cypherock/coin-support-stellar';
import {
  getDefaultUnit,
  getParsedAmount,
  formatDisplayPrice,
  getAsset,
} from '@cypherock/coin-support-utils';
import { IPreparedXrpTransaction } from '@cypherock/coin-support-xrp';
import { coinFamiliesMap, CoinFamily } from '@cypherock/coins';
import {
  LangDisplay,
  DialogBox,
  DialogBoxFooter,
  DialogBoxBody,
  Typography,
  walletIcon,
  Button,
  QrCode,
  Image,
  SummaryBox,
  SummaryItemType,
  ScrollableContainer,
} from '@cypherock/cysync-ui';
import { BigNumber } from '@cypherock/cysync-utils';
import { AccountTypeMap } from '@cypherock/db-interfaces';
import React from 'react';

import { CoinIcon } from '~/components';
import { useCurrency } from '~/context';
import { analyticsService, ANALYTICS_EVENTS } from '~/services/analytics';
import {
  selectLanguage,
  selectCurrentCurrencyPriceInfos,
  useAppSelector,
} from '~/store';

import { useSendDialog } from '../context';
import { useLabelSuffix } from '../hooks';

// Sia has address length of 76, so needs to be displayed in 2 lines
const formatAddressSia = (address: string): string => {
  const midPoint = Math.ceil(address.length / 2);
  const line1 = address.slice(0, midPoint);
  const line2 = address.slice(midPoint);

  return `${line1}\n${line2}`;
};

export const SummaryDialog: React.FC = () => {
  const {
    onNext,
    onPrevious,
    selectedAccount,
    selectedAccountParent,
    selectedWallet,
    transaction,
    getComputedFee,
    isPrivateSend,
    privateEstimate,
    privateDefaultUnit,
  } = useSendDialog();
  const lang = useAppSelector(selectLanguage);
  const privateText = lang.strings.send.privateSend.summary;
  const { currentCurrency } = useCurrency();
  const priceInfos = useAppSelector(state =>
    selectCurrentCurrencyPriceInfos(state, currentCurrency),
  );
  const button = lang.strings.buttons;
  const displayText = lang.strings.send.summary;
  const getLabelSuffix = useLabelSuffix();
  const getToDetails = () => {
    const account = selectedAccount;
    const coinPrice = priceInfos.find(p => p.assetId === account?.assetId);
    if (!account || !coinPrice) return [];

    const details = transaction?.userInputs.outputs.flatMap((output, index) => {
      const { amount, unit } = getParsedAmount({
        coinId: account.parentAssetId,
        assetId: account.assetId,
        amount: output.amount,
        unitAbbr:
          account.unit ??
          getDefaultUnit(account.parentAssetId, account.assetId).abbr,
      });
      const value = formatDisplayPrice(
        new BigNumber(amount).multipliedBy(coinPrice.latestPrice),
        currentCurrency,
      );

      const privateRecipientDetails: SummaryItemType = isPrivateSend
        ? [
            {
              id: 'private-final-recipient',
              leftIcon: <QrCode width="11px" height="20px" />,
              leftText: privateText.finalRecipient,
              rightText: output.address,
            },
            ...(privateEstimate
              ? [
                  {
                    id: 'private-expected-amount',
                    leftText: privateText.expectedAmount,
                    rightText: `${privateEstimate.expectedAmountOut} ${privateDefaultUnit}`,
                  },
                ]
              : []),
            { isDivider: true, id: 'private-recipient-divider' },
          ]
        : [];

      const outputDetails: SummaryItemType = [
        ...privateRecipientDetails,
        // A private send has no deposit address until the order is created
        ...(isPrivateSend
          ? []
          : [
              {
                id: `toDetail-address-${output.address}`,
                leftIcon: <QrCode width="11px" height="20px" />,
                leftText: displayText.to,
                rightText:
                  selectedAccount?.familyId === 'sia'
                    ? formatAddressSia(output.address)
                    : output.address,
              },
            ]),
        {
          id: `toDetail-amount-${output.address}`,
          leftText: displayText.amount,
          rightText: `${amount} ${unit.abbr}`,
          rightSubText: value,
        },
      ];

      if (transaction.userInputs.outputs.length > 1 && output.remarks) {
        outputDetails.push({
          id: `remarks-${output.address}`,
          leftText: `${displayText.remarks}`,
          rightText: output.remarks,
        });
      }

      if (index !== transaction.userInputs.outputs.length - 1) {
        outputDetails.push({
          id: `remarks-${output.address}-divider`,
          isDivider: true,
        });
      }

      return outputDetails;
    });
    if (details && details.length > 2) {
      return [details];
    }
    return details ?? [];
  };

  const getTotalAmount = () => {
    const account = selectedAccount;
    const assetPrice = priceInfos.find(p => p.assetId === account?.assetId);
    const parentAssetPrice = priceInfos.find(
      p => p.assetId === account?.parentAssetId,
    );
    if (!account || !assetPrice || !parentAssetPrice) return [];
    let totalAmount = new BigNumber(0);

    transaction?.userInputs.outputs.forEach(output => {
      totalAmount = totalAmount.plus(output.amount);
    });

    const { amount } = getParsedAmount({
      coinId: account.parentAssetId,
      assetId: account.assetId,
      amount: totalAmount.toString(),
      unitAbbr:
        account.unit ??
        getDefaultUnit(account.parentAssetId, account.assetId).abbr,
    });
    const amountValue = new BigNumber(amount).multipliedBy(
      assetPrice.latestPrice,
    );

    const totalFee = new BigNumber(
      getComputedFee(account.familyId as CoinFamily, transaction),
    );

    const { amount: feeAmount } = getParsedAmount({
      coinId: account.parentAssetId,
      amount: totalFee.toString(),
      unitAbbr: getDefaultUnit(account.parentAssetId).abbr,
    });
    const feeValue = new BigNumber(feeAmount).multipliedBy(
      parentAssetPrice.latestPrice,
    );

    const totalValue = formatDisplayPrice(
      amountValue.plus(feeValue),
      currentCurrency,
    );

    return [
      {
        id: 'total-amount-details',
        leftText: displayText.debit,
        rightText: totalValue,
      },
    ];
  };

  const getFeeDetails = () => {
    const details = [];
    const account = selectedAccount;
    if (account?.familyId === coinFamiliesMap.canton) return [];

    const isIcpToken =
      account?.familyId === coinFamiliesMap.icp &&
      account.type === AccountTypeMap.subAccount;

    const coinPrice = priceInfos.find(
      p =>
        p.assetId === (isIcpToken ? account.assetId : account?.parentAssetId),
    );
    if (!account || !coinPrice) return [];
    const { amount, unit } = getParsedAmount({
      coinId: account.parentAssetId,
      assetId: isIcpToken ? account.assetId : undefined,
      amount: getComputedFee(account.familyId as CoinFamily, transaction),
      unitAbbr: getDefaultUnit(
        account.parentAssetId,
        isIcpToken ? account.assetId : undefined,
      ).abbr,
    });

    const value = formatDisplayPrice(
      new BigNumber(amount).multipliedBy(coinPrice.latestPrice),
      currentCurrency,
    );

    details.push({
      id: 'fee-details',
      leftText: displayText.network + getLabelSuffix(selectedAccount),
      rightText: `${amount} ${unit.abbr}`,
      rightSubText: value,
    });

    return details;
  };

  const getFromDetails = () => {
    const fromDetails = [
      {
        id: 'wallet',
        name: selectedWallet?.name ?? '',
        muted: true,
      },
      {
        id: 'account',
        name: selectedAccountParent?.name ?? selectedAccount?.name ?? '',
        muted: false,
        icon: <CoinIcon parentAssetId={selectedAccount?.parentAssetId ?? ''} />,
      },
    ];
    if (selectedAccount?.type === AccountTypeMap.subAccount) {
      const token = getAsset(
        selectedAccount.parentAssetId,
        selectedAccount.assetId,
      );

      fromDetails.push({
        id: 'asset',
        name: token.name,
        muted: false,
        icon: (
          <CoinIcon
            parentAssetId={selectedAccount.parentAssetId}
            assetId={selectedAccount.assetId}
          />
        ),
      });
    }
    return fromDetails;
  };
  const getTransactionRemarks = () => {
    if (!transaction || !transaction.userInputs.outputs) return [];

    const transactionDetails = transaction.userInputs.outputs
      .filter(output => output.remarks)
      .map((output, index) => ({
        id: `remark-${transaction.accountId}-${index}`,
        leftText: displayText.remarks,
        rightText: output.remarks,
      }));

    return transactionDetails;
  };

  const getDestinationTagDetails = () => {
    if (!transaction || !transaction.userInputs.outputs) return [];
    const txn = transaction as IPreparedXrpTransaction;
    if (txn.userInputs.outputs[0]?.destinationTag === undefined) return [];

    const destinationTagDetails = txn.userInputs.outputs
      .filter(output => output.destinationTag !== undefined)
      .map((output, index) => ({
        id: `destinationTag-${txn.accountId}-${index}`,
        leftText: displayText.destinationTag,
        rightText: output.destinationTag?.toString() ?? '',
      }));

    return destinationTagDetails;
  };

  const getMemoDetails = () => {
    if (!transaction || !transaction.userInputs.outputs) return [];

    if (selectedAccount?.familyId === coinFamiliesMap.icp) {
      const icpTxn = transaction as IPreparedIcpTransaction;

      if (icpTxn.userInputs.outputs[0]?.memo !== undefined) {
        return icpTxn.userInputs.outputs
          .filter(output => output.memo !== undefined)
          .map((output, index) => ({
            id: `memo-${icpTxn.accountId}-${index}`,
            leftText: displayText.memo,
            rightText: output.memo ?? '',
          }));
      }
    }

    if (selectedAccount?.familyId === coinFamiliesMap.stellar) {
      const stellarTxn = transaction as IPreparedStellarTransaction;

      if (stellarTxn.userInputs.outputs[0]?.memo) {
        return stellarTxn.userInputs.outputs
          .filter(
            output => output.memo && output.memo.type !== IStellarMemoType.NONE,
          )
          .map((output, index) => {
            const memoType = output.memo?.type ?? '';
            const memoValue = output.memo?.value ?? '';

            let displayValue = '';

            if (
              memoType === IStellarMemoType.HASH ||
              memoType === IStellarMemoType.RETURN
            ) {
              if (memoValue.length > 16) {
                displayValue = `${memoType}: ${memoValue.substring(
                  0,
                  8,
                )}...${memoValue.substring(memoValue.length - 8)}`;
              } else {
                displayValue = `${memoType}: ${memoValue}`;
              }
            } else if (
              memoType === IStellarMemoType.ID ||
              memoType === IStellarMemoType.TEXT
            ) {
              displayValue = `${memoType}: ${memoValue}`;
            }

            return {
              id: `memo-${stellarTxn.accountId}-${index}`,
              leftText: displayText.memo,
              rightText: displayValue,
            };
          });
      }
    }

    if (selectedAccount?.familyId === coinFamiliesMap.zcash) {
      // memo is only sent with a shielded output
      const memo = (transaction as IPreparedZcashTransaction).computedData
        .shieldedOutput?.memo;
      return memo
        ? [
            {
              id: `memo-${transaction.accountId}`,
              leftText: displayText.memo,
              rightText: memo,
            },
          ]
        : [];
    }

    if (selectedAccount?.familyId === coinFamiliesMap.canton) {
      const cantonTxn = transaction as IPreparedCantonTransaction;
      return cantonTxn.userInputs.outputs
        .filter(output => output.memo !== undefined && output.memo !== '')
        .map((output, index) => ({
          id: `memo-${cantonTxn.accountId}-${index}`,
          leftText: displayText.memo,
          rightText: output.memo,
        }));
    }

    return [];
  };

  const getExpirationDateDetails = () => {
    if (!transaction || !transaction.userInputs.outputs) return [];
    const cantonTxn = transaction as IPreparedCantonTransaction;
    return cantonTxn.userInputs.outputs
      .filter(output => output.expiry !== undefined && output.expiry.key)
      .map((output, index) => ({
        id: `expiry-${cantonTxn.accountId}-${index}`,
        leftText: displayText.expirationDate,
        rightText: output.expiry?.key,
      }));
  };

  const isSingleTransaction = transaction?.userInputs.outputs.length === 1;
  const expirationDateDetails = getExpirationDateDetails();

  return (
    <DialogBox width={600}>
      <DialogBoxBody p={0} pt={5}>
        <Typography variant="h5" $textAlign="center">
          <LangDisplay text={displayText.title} />
        </Typography>

        <ScrollableContainer $maxHeight={{ def: '40vh', lg: '65vh' }}>
          <DialogBoxBody p={0} px={4} pb={5} gap={24}>
            <SummaryBox
              items={[
                {
                  id: 'from',
                  leftText: displayText.from,
                  leftIcon: (
                    <Image
                      src={walletIcon}
                      alt="From"
                      $width="15px"
                      $height="12px"
                    />
                  ),
                  rightComponent: getFromDetails(),
                },
                { isDivider: true, id: '2' },
                ...getToDetails(),
                ...getDestinationTagDetails(),
                ...getMemoDetails(),
                ...(isSingleTransaction &&
                transaction.userInputs.outputs[0].remarks
                  ? [...getTransactionRemarks(), { isDivider: true, id: '5' }]
                  : []),
                ...getFeeDetails(),
                { isDivider: true, id: '6' },
                // Zcash only: no second divider around an empty expiry row
                ...(expirationDateDetails.length > 0 ||
                selectedAccount?.familyId !== coinFamiliesMap.zcash
                  ? [...expirationDateDetails, { isDivider: true, id: '7' }]
                  : []),
                ...getTotalAmount(),
              ]}
            />
          </DialogBoxBody>
        </ScrollableContainer>
      </DialogBoxBody>
      <DialogBoxFooter height={101}>
        <Button variant="secondary" onClick={onPrevious}>
          <LangDisplay text={button.back} />
        </Button>
        <Button
          variant="primary"
          onClick={() => {
            analyticsService.trackEvent(ANALYTICS_EVENTS.SEND_VIEWED_SUMMARY, {
              assetId: selectedAccount?.assetId,
              action: 'confirmed',
            });
            onNext();
          }}
        >
          <LangDisplay text={button.continue} />
        </Button>
      </DialogBoxFooter>
    </DialogBox>
  );
};
