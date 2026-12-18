import type { Meta, StoryObj } from '@storybook/react';

import { BillingSummary } from '../../../components';

const meta: Meta<typeof BillingSummary> = {
  title: 'molecules/InheritanceBilling/BillingSummary',
  component: BillingSummary,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof meta>;

export const WaitingForPayment: Story = {
  args: {
    $width: 560,
    rows: [
      { label: 'Plan', value: 'Gold · 2 years' },
      { label: 'Total', value: '$298' },
      { label: 'Auto-renew', value: 'On' },
    ],
  },
};

export const PaymentSuccessful: Story = {
  args: {
    $width: 560,
    rows: [
      { label: 'Active until', value: '4 Dec 2028' },
      { label: 'Paid today', value: '$298 · Visa •• 4242' },
      { label: 'Auto-renew', value: 'On · $149 on 4 Dec 2028' },
    ],
  },
};
