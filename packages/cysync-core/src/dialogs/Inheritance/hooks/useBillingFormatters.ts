import { parseLangTemplate } from '@cypherock/cysync-ui';
import { format as formatDate } from 'date-fns';
import { useMemo } from 'react';

import { formatBillingAmount } from '~/services';
import { selectLanguage, useAppSelector } from '~/store';

export const BILLING_DATE_FORMAT = 'd MMM yyyy';

export const useBillingFormatters = (currency: string) => {
  const lang = useAppSelector(selectLanguage);
  const strings = lang.strings.inheritanceBilling;

  return useMemo(
    () => ({
      date: (timestamp?: number) =>
        timestamp ? formatDate(timestamp, BILLING_DATE_FORMAT) : '-',
      amount: (amountInMinorUnits: number, amountCurrency?: string) =>
        formatBillingAmount(amountInMinorUnits, amountCurrency ?? currency),
      years: (count: number) =>
        parseLangTemplate(
          count === 1
            ? strings.checkout.card.year
            : strings.checkout.card.years,
          { count },
        ),
    }),
    [currency, strings],
  );
};
