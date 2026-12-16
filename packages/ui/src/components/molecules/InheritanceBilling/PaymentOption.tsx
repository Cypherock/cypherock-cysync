import React, { FC, ReactNode } from 'react';
import styled from 'styled-components';

import { Flex, RadioButton, Typography } from '../../atoms';

export interface PaymentOptionProps {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  isSelected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  children?: ReactNode;
}

const Wrapper = styled.div<{ $isSelected: boolean; $disabled: boolean }>`
  display: flex;
  flex-direction: column;
  width: 100%;
  border-radius: 8px;
  border: 1px solid
    ${({ theme, $isSelected }) =>
      $isSelected ? theme.palette.border.gold : 'transparent'};
  background: ${({ theme }) => theme.palette.background.separatorSecondary};
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
`;

const Header = styled.div<{ $clickable: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 24px;
  cursor: ${({ $clickable }) => ($clickable ? 'pointer' : 'default')};
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 0 24px 16px 24px;
`;

export const PaymentOption: FC<PaymentOptionProps> = ({
  title,
  subtitle,
  leading,
  trailing,
  isSelected,
  onSelect,
  disabled,
  children,
}) => {
  const isClickable = !disabled && !isSelected;

  const handleSelect = () => {
    if (isClickable) onSelect();
  };

  return (
    <Wrapper $isSelected={isSelected} $disabled={Boolean(disabled)}>
      <Header
        $clickable={isClickable}
        onClick={handleSelect}
        role="radio"
        aria-checked={isSelected}
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') handleSelect();
        }}
      >
        <Flex align="center" gap={16}>
          <RadioButton checked={isSelected} disabled={disabled} />
          {leading}
          <Flex direction="column" gap={4}>
            <Typography $fontSize={14} $fontWeight="medium">
              {title}
            </Typography>
            {subtitle && (
              <Typography $fontSize={12} color="muted">
                {subtitle}
              </Typography>
            )}
          </Flex>
        </Flex>
        {trailing}
      </Header>
      {isSelected && children && <Body>{children}</Body>}
    </Wrapper>
  );
};

PaymentOption.defaultProps = {
  subtitle: undefined,
  leading: undefined,
  trailing: undefined,
  disabled: false,
  children: undefined,
};
