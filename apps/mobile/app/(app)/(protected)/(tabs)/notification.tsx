import React, { useEffect, useMemo, useState } from 'react';
import {
  Card,
  Container,
  NotificationItem,
  ScreenContainer,
  TransactionType,
  Typography,
} from '@/components/ui';
import NoDataScreen from '@/components/ui/molecules/NoDataScreen';
import {
  selectLanguage,
  selectNotifications,
  selectUnHiddenAccounts,
  selectWallets,
  useAppSelector,
} from '@/store';
import { createSelector } from '@reduxjs/toolkit';
import {
  markAllTransactionNotificationRead,
  markTransactionNotificationClicked,
} from '@/actions';
import { ITransaction, TransactionStatus } from '@cypherock/db-interfaces';
import { getDisplayTransactionType } from '@/utils/transactions';
import { getNotificationText } from '@/utils/notificationText';
import { router, useNavigation } from 'expo-router';
import { useHistoryContext } from '@/contexts/useHistoryContext';
import { useTransactions } from '@/hooks';
import { FlashList } from '@shopify/flash-list';
import { TouchableOpacity } from 'react-native';
import { format as formatDate } from 'date-fns';
import lodash from 'lodash';
import { CoinIcon } from '@/components/core';

const selector = createSelector(
  [selectLanguage, selectNotifications, selectWallets, selectUnHiddenAccounts],
  (lang, notifications, { wallets }, { accounts }) => ({
    lang,
    wallets,
    accounts,
    ...notifications,
  }),
);

interface NotificationRowData {
  isGroupHeader?: boolean;
  groupText?: string;
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  time: string;
  txn: ITransaction;
  assetIcon: React.JSX.Element;
  title: string;
}

const MAX_NOTIFICATIONS_TO_SHOW = 15;

export default function Notification() {
  const { lang, wallets, accounts, transactions, unreadTransactions } =
    useAppSelector(selector);
  const { displayedData, findRow } = useTransactions();
  const { setSelectedTransaction, setFrom } = useHistoryContext();
  const navigation = useNavigation();
  const [notificationClicked, setNotificationClicked] = useState(false);

  const handleShowMore = () => {
    router.push('/history');
  };

  const onClose = () => {
    if (notificationClicked || unreadTransactions == 0) return;
    markAllTransactionNotificationRead(transactions);
  };

  const onNotificationClick = (t: NotificationRowData) => {
    const transaction = findRow(t.id);
    setSelectedTransaction(transaction);
    setFrom('/notification');
    setNotificationClicked(true);
    markTransactionNotificationClicked(t.txn);
  };

  const displayTransactions = useMemo(() => {
    const formattedTxns = transactions
      .slice(0, Math.min(unreadTransactions, MAX_NOTIFICATIONS_TO_SHOW))
      .map(t => ({
        id: t.__id ?? '',
        type: t.type as TransactionType,
        title: getDisplayTransactionType(t, lang.strings),
        status: t.status,
        assetIcon: (
          <CoinIcon
            parentAssetId={t.parentAssetId}
            assetId={t.assetId}
            size={12}
          />
        ),
        description: getNotificationText({
          txn: t,
          strings: lang.strings,
          wallets,
          accounts,
        }),
        time: formatDate(t.timestamp, 'h:mm a'),
        txn: t,
      }));

    const groupedList = lodash.groupBy(formattedTxns, t =>
      formatDate(t.txn.timestamp, 'eeee, MMMM d yyyy'),
    );

    const newList: ((typeof formattedTxns)[0] & {
      isGroupHeader?: boolean;
      groupText?: string;
      id: string;
    })[] = [];

    for (const [date, groupItems] of Object.entries(groupedList)) {
      newList.push({ isGroupHeader: true, groupText: date, id: date } as any);
      newList.push(...groupItems);
    }

    return newList;
  }, [transactions]);

  useEffect(() => {
    setNotificationClicked(false);
    navigation.setOptions({
      showDiscard: true,
    });
  }, []);

  const renderNotification = (item: NotificationRowData) => {
    if (item.isGroupHeader) {
      return (
        <Card style={{ marginTop: 16, paddingVertical: 4 }}>
          <Typography type="para">{item.groupText}</Typography>
        </Card>
      );
    }

    return (
      <NotificationItem
        isClicked={(item.txn as any).isClicked}
        type={item.type}
        onPress={() => onNotificationClick(item)}
        status={item.status}
        icon={item.assetIcon}
        info={getNotificationText({
          txn: item.txn,
          strings: lang.strings,
          accounts,
          wallets,
        })}
        time={item.time}
        title={item.title}
      />
    );
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('blur', onClose);
    return unsubscribe;
  }, [navigation, notificationClicked, transactions]);

  return (
    <ScreenContainer>
      {transactions.length === 0 ||
      displayedData.length === 0 ||
      unreadTransactions === 0 ? (
        <NoDataScreen
          title={lang.strings.notifications.noTransactions.title}
          description={lang.strings.notifications.noTransactions.subTitle}
        />
      ) : (
        <Container
          style={{
            flex: 1,
            width: '100%',
            overflow: 'hidden',
          }}
        >
          <FlashList
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: 16,
            }}
            data={displayTransactions}
            renderItem={({ item }) => renderNotification(item)}
            getItemType={item => {
              return item.isGroupHeader ? 'sectionHeader' : 'row';
            }}
            ListFooterComponent={
              <TouchableOpacity
                onPress={handleShowMore}
                style={{ marginTop: 16 }}
              >
                <Card>
                  <Typography type="h4" color="secondary">
                    Show More
                  </Typography>
                </Card>
              </TouchableOpacity>
            }
          />
        </Container>
      )}
    </ScreenContainer>
  );
}
