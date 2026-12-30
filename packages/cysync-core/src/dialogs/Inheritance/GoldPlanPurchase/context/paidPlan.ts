import { IInheritancePlanBilling } from '@cypherock/db-interfaces';

import {
  addYearsToTimestamp,
  BILLING_REASON_CARD_COUNTRY,
  InheritanceBillingSessionResponse,
  InheritanceBillingSessionStatusResponse,
  parseServerDate,
  toPlanBilling,
} from '~/services';

interface IServerPlanState {
  expireAt?: number;
  billing?: IInheritancePlanBilling;
}

// Reads the plan dates and billing state after a paid checkout. Whatever the
// payment status leaves out is taken from the plan itself.
export const resolvePaidPlan = async (params: {
  status: InheritanceBillingSessionStatusResponse;
  years: number;
  fetchPlan: () => Promise<IServerPlanState>;
}) => {
  const { status } = params;
  const purchasedAt = parseServerDate(status.activationDate) ?? Date.now();
  let serverExpiry = parseServerDate(
    status.expiryDate ?? status.billing?.expiryDate,
  );
  let billing = toPlanBilling(status.billing);

  if (serverExpiry === undefined || !billing) {
    const fetched = await params.fetchPlan();
    serverExpiry = serverExpiry ?? fetched.expireAt;
    billing = billing ?? fetched.billing;
  }

  // The local plan row needs a date; the estimate is only used when the
  // server could not be read at all and is replaced by the next sync.
  const expireAt =
    serverExpiry ?? addYearsToTimestamp(purchasedAt, params.years);

  return { purchasedAt, expireAt, billing };
};

export const toPaymentSummary = (
  status: InheritanceBillingSessionStatusResponse,
  session: InheritanceBillingSessionResponse,
) => {
  const paidCard = status.payment?.card;

  return {
    paidAmount: status.payment?.amount ?? session.amount ?? undefined,
    paidCurrency: status.payment?.currency ?? session.currency ?? undefined,
    paidCard:
      paidCard?.brand && paidCard.last4
        ? { brand: paidCard.brand, last4: paidCard.last4 }
        : undefined,
    isAutoRenewRefused: status.reason === BILLING_REASON_CARD_COUNTRY,
  };
};
