import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';

import {
  AutoRenewRow,
  Flex,
  PaymentOption,
  Typography,
  YearsStepper,
} from '../../../components';

const PRICE_PER_YEAR = 149;

const CheckoutOptions: React.FC<{ initial: 'card' | 'code' | 'crypto' }> = ({
  initial,
}) => {
  const [selected, setSelected] = React.useState(initial);
  const [years, setYears] = React.useState(2);
  const [autoRenew, setAutoRenew] = React.useState(true);

  return (
    <Flex direction="column" gap={8} width="720px">
      <PaymentOption
        title="Pay by card"
        trailing={
          <Typography $fontSize={12} color="muted">
            Visa · Mastercard · Amex
          </Typography>
        }
        isSelected={selected === 'card'}
        onSelect={() => setSelected('card')}
      >
        <Flex justify="space-between" align="center">
          <Flex direction="column" gap={4}>
            <Typography $fontSize={14}>Plan duration</Typography>
            <Typography $fontSize={12} color="muted">
              Choose 1 to 5 years. Every year costs ${PRICE_PER_YEAR}.
            </Typography>
          </Flex>
          <YearsStepper
            value={years}
            min={1}
            max={5}
            label={`${years} ${years === 1 ? 'year' : 'years'}`}
            onChange={setYears}
          />
        </Flex>
        <Flex justify="space-between" align="center">
          <Typography $fontSize={14}>Total today</Typography>
          <Typography $fontSize={20} $fontWeight="semibold">
            ${PRICE_PER_YEAR * years}
          </Typography>
        </Flex>
        <AutoRenewRow
          title="Auto-renew every year"
          note={
            autoRenew
              ? `Renews yearly at $${PRICE_PER_YEAR} on this card. Turn off any time in Cypherock Cover.`
              : 'Your plan will end when the paid years run out. You can turn on auto-renew later.'
          }
          checked={autoRenew}
          onToggle={setAutoRenew}
        />
      </PaymentOption>
      <PaymentOption
        title="I have an activation code"
        subtitle="From the Cypherock website, an X1 bundle or a crypto purchase"
        isSelected={selected === 'code'}
        onSelect={() => setSelected('code')}
      >
        <Typography $fontSize={12} color="muted">
          Activation code input goes here
        </Typography>
      </PaymentOption>
      <PaymentOption
        title="Pay with crypto"
        subtitle="Pay on cypherock.com, then enter your activation code here"
        trailing={
          <Typography $fontSize={12} color="muted">
            Opens website
          </Typography>
        }
        isSelected={selected === 'crypto'}
        onSelect={() => setSelected('crypto')}
      />
    </Flex>
  );
};

const meta: Meta<typeof CheckoutOptions> = {
  title: 'molecules/InheritanceBilling/PaymentOption',
  component: CheckoutOptions,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof meta>;

export const CardSelected: Story = { args: { initial: 'card' } };
export const ActivationCodeSelected: Story = { args: { initial: 'code' } };
