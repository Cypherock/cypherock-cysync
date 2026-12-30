import React, { FC } from 'react';
import styled from 'styled-components';

import { Typography } from '../../atoms';

export interface YearsStepperProps {
  value: number;
  min: number;
  max: number;
  label: string;
  onChange: (value: number) => void;
  disabled?: boolean;
  decreaseLabel?: string;
  increaseLabel?: string;
}

const Wrapper = styled.div`
  display: flex;
  align-items: stretch;
  height: 36px;
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.palette.border.separator};
  overflow: hidden;
`;

const StepButton = styled.button`
  width: 36px;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.palette.text.white};
  font-size: 16px;
  cursor: pointer;

  &:disabled {
    color: ${({ theme }) => theme.palette.text.disabled};
    cursor: not-allowed;
  }
`;

const Value = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 92px;
  padding: 0 12px;
  border-left: 1px solid ${({ theme }) => theme.palette.border.separator};
  border-right: 1px solid ${({ theme }) => theme.palette.border.separator};
`;

export const YearsStepper: FC<YearsStepperProps> = ({
  value,
  min,
  max,
  label,
  onChange,
  disabled,
  decreaseLabel,
  increaseLabel,
}) => (
  <Wrapper>
    <StepButton
      type="button"
      aria-label={decreaseLabel}
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      disabled={disabled || value <= min}
      onClick={() => onChange(Math.max(min, value - 1))}
    >
      −
    </StepButton>
    <Value>
      <Typography $fontSize={14}>{label}</Typography>
    </Value>
    <StepButton
      type="button"
      aria-label={increaseLabel}
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      disabled={disabled || value >= max}
      onClick={() => onChange(Math.min(max, value + 1))}
    >
      +
    </StepButton>
  </Wrapper>
);

YearsStepper.defaultProps = {
  disabled: false,
  decreaseLabel: undefined,
  increaseLabel: undefined,
};
