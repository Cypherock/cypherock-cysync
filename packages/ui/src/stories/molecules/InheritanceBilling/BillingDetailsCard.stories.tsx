import type { Meta, StoryObj } from '@storybook/react';

import { ClockIcon, WalletIcon } from '../../../assets';
import { BillingDetailsCard } from '../../../components';

const meta: Meta<typeof BillingDetailsCard> = {
  title: 'molecules/InheritanceBilling/BillingDetailsCard',
  component: BillingDetailsCard,
  tags: ['autodocs'],
  parameters: { actions: { argTypesRegex: null } },
};

export default meta;

type Story = StoryObj<typeof meta>;

const noop = () => {
  // Dummy function
};

export const AutoRenewOn: Story = {
  args: {
    title: 'Billing',
    statusText: 'Auto-renew on',
    statusVariant: 'success',
    fields: [
      { label: 'Next charge', icon: ClockIcon, value: '$149 on 13 Nov 2027' },
      { label: 'Payment card', icon: WalletIcon, value: 'Visa •• 4242' },
      { label: 'Plan active until', icon: ClockIcon, value: '13 Nov 2027' },
    ],
    actions: [
      { text: 'Update card', onClick: noop },
      { text: 'Add years', onClick: noop },
    ],
    secondaryAction: { text: 'Turn off auto-renew', onClick: noop },
  },
};

export const PaymentFailed: Story = {
  args: {
    title: 'Billing',
    statusText: 'Payment failed',
    statusVariant: 'error',
    fields: [
      {
        label: 'Next charge',
        icon: ClockIcon,
        value: 'Retrying · 18 days left',
        isDanger: true,
      },
      {
        label: 'Payment card',
        icon: WalletIcon,
        value: 'Visa •• 4242 · Declined',
        isDanger: true,
      },
      { label: 'Grace period ends', icon: ClockIcon, value: '1 Dec 2027' },
    ],
    actions: [{ text: 'Update card', onClick: noop }],
    secondaryAction: { text: 'Turn off auto-renew', onClick: noop },
  },
};

export const AutoRenewOff: Story = {
  args: {
    title: 'Billing',
    statusText: 'Auto-renew off',
    statusVariant: 'muted',
    fields: [
      {
        label: 'Renewal',
        icon: ClockIcon,
        value: 'Off · plan ends 13 Nov 2027',
      },
      { label: 'Payment card', icon: WalletIcon, value: 'No card on file' },
      { label: 'Plan active until', icon: ClockIcon, value: '13 Nov 2027' },
    ],
    actions: [
      { text: 'Turn on auto-renew', onClick: noop },
      { text: 'Add years', onClick: noop },
    ],
  },
};
