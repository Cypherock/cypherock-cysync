import type { Meta, StoryObj } from '@storybook/react';

import { DashboardWallet } from '../../components';

const meta: Meta<typeof DashboardWallet> = {
  component: DashboardWallet,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof meta>;

const lang = {
  dashboard: {
    wallet: {
      renewNow: 'Renew Now',
      buyNow: 'Buy Now',
      created: 'Created',
      expiredOn: 'Expired on',
      expiresIn: 'Expires in',
      expiry: 'Expiry',
      expiring: 'Expiring',
      expired: 'Expired',
      pending: 'Pending',
      silver: 'Silver',
      gold: 'Gold',
      hours: 'Hours',
      setupCover: 'Setup Cypherock Cover',
      renews: 'Renews',
      expires: 'Expires',
      failed: 'Failed',
      days: 'days',
      daysLeft: 'days left',
      payNow: 'Pay now',
    },
  },
};

export const Default: Story = {
  args: {
    isNone: false,
    type: 'silver',
    isExpiring: false,
    isExpired: false,
    isPaymentPending: false,
    name: 'My Default Wallet',
    lang,
    startDate: new Date('2024-01-21').getTime(),
    expiryDate: new Date('2025-09-21').getTime(),
  },
};

export const SetupCover: Story = {
  args: {
    ...Default.args,
    isNone: true,
  },
};

export const SilverPlan: Story = {
  args: {
    ...Default.args,
    type: 'silver',
  },
};

export const GoldPlan: Story = {
  args: {
    ...Default.args,
    type: 'gold',
    name: 'My Gold Wallet',
  },
};

export const ExpiringPlan: Story = {
  args: {
    ...Default.args,
    isExpiring: true,
  },
};

export const ExpiredPlan: Story = {
  args: {
    ...Default.args,
    isExpired: true,
    expiryDate: new Date('2023-01-21').getTime(),
  },
};

export const PendingPayment: Story = {
  args: {
    ...Default.args,
    isPaymentPending: true,
  },
};

const DAY = 24 * 60 * 60 * 1000;

export const BillingRenews: Story = {
  args: {
    ...GoldPlan.args,
    name: 'AutoRenewOn',
    billingState: 'renews',
    expiryDate: Date.now() + 300 * DAY,
  },
};

export const BillingExpires: Story = {
  args: {
    ...GoldPlan.args,
    name: 'AutoRenewOff',
    billingState: 'expires',
    expiryDate: Date.now() + 300 * DAY,
  },
};

export const BillingExpiringSoon: Story = {
  args: {
    ...GoldPlan.args,
    name: 'ExpiringSoon',
    billingState: 'expiringSoon',
    billingDaysLeft: 12,
    expiryDate: Date.now() + 12 * DAY,
  },
};

export const BillingPaymentFailed: Story = {
  args: {
    ...GoldPlan.args,
    name: 'PaymentFailed',
    billingState: 'paymentFailed',
    billingDaysLeft: 18,
    expiryDate: Date.now() + 18 * DAY,
  },
};

export const BillingLapsed: Story = {
  args: {
    ...GoldPlan.args,
    name: 'Lapsed',
    isExpired: true,
    billingState: 'lapsed',
    expiryDate: new Date('2024-01-21').getTime(),
  },
};

export const PendingWithPayNow: Story = {
  args: {
    ...GoldPlan.args,
    name: 'NotPaidYet',
    isPaymentPending: true,
    onPayNow: () => {
      // Dummy function
    },
  },
};
