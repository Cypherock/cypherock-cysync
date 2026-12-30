import {
  Flex,
  LangDisplay,
  parseLangTemplate,
  Typography,
} from '@cypherock/cysync-ui';
import React from 'react';

import { selectLanguage, useAppSelector } from '~/store';

import { BillingPanel } from '../../../components';
import { useBillingFormatters } from '../../../hooks';
import { useInheritanceGoldPlanPurchaseDialog } from '../../context';

export const AutoRenewOffer = () => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling.offer;

  const {
    onClose,
    billingConfig,
    isCardPaymentAvailable,
    activationDetails,
    startSaveCard,
    isStartingSaveCard,
  } = useInheritanceGoldPlanPurchaseDialog();

  const format = useBillingFormatters(billingConfig.currency);
  const date = format.date(activationDetails?.expireAt);

  if (!isCardPaymentAvailable) {
    return (
      <BillingPanel
        variant="success"
        title={strings.title}
        subtext={parseLangTemplate(strings.subtext, { date })}
        primaryButton={{ text: lang.strings.buttons.done, onClick: onClose }}
        withConfetti
      />
    );
  }

  return (
    <BillingPanel
      variant="success"
      title={strings.title}
      subtext={parseLangTemplate(strings.subtext, { date })}
      secondaryButton={{
        text: strings.buttons.maybeLater,
        onClick: onClose,
        disabled: isStartingSaveCard,
      }}
      primaryButton={{
        text: strings.buttons.turnOn,
        onClick: startSaveCard,
        isLoading: isStartingSaveCard,
        disabled: isStartingSaveCard,
      }}
      withConfetti
    >
      <Flex
        direction="column"
        gap={8}
        width="100%"
        px={3}
        py={2}
        $bgColor="separatorSecondary"
        $borderRadius={8}
      >
        <Typography $fontSize={16} $fontWeight="medium">
          <LangDisplay text={strings.heading} />
        </Typography>
        <Typography $fontSize={14} color="muted">
          <LangDisplay
            text={strings.body}
            variables={{
              price: format.amount(billingConfig.renewalAmount),
              date,
            }}
          />
        </Typography>
        <Typography $fontSize={14} color="muted">
          <LangDisplay text={strings.why} />
        </Typography>
      </Flex>
      <Typography $fontSize={12} color="muted" $textAlign="center">
        <LangDisplay text={strings.later} />
      </Typography>
    </BillingPanel>
  );
};
