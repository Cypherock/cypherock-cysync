import React, { FC } from 'react';
import styled from 'styled-components';

import { Typography } from '../../atoms';
import { width, WidthProps } from '../../utils';

export interface BillingSummaryRow {
  label: string;
  value: string;
}

export interface BillingSummaryProps extends WidthProps {
  rows: BillingSummaryRow[];
}

const Wrapper = styled.div<WidthProps>`
  display: flex;
  flex-direction: column;
  width: 100%;
  border-radius: 8px;
  background: ${({ theme }) => theme.palette.background.separatorSecondary};
  ${width}
`;

const Row = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 12px 24px;

  & + & {
    border-top: 1px solid ${({ theme }) => theme.palette.border.separator};
  }
`;

export const BillingSummary: FC<BillingSummaryProps> = ({ rows, ...rest }) => (
  <Wrapper {...rest}>
    {rows.map(row => (
      <Row key={row.label}>
        <Typography $fontSize={14} color="muted">
          {row.label}
        </Typography>
        <Typography $fontSize={14} $textAlign="right">
          {row.value}
        </Typography>
      </Row>
    ))}
  </Wrapper>
);
