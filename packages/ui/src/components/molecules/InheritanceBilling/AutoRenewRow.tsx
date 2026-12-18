import React, { FC } from 'react';

import { Flex, Toggle, Typography } from '../../atoms';

export interface AutoRenewRowProps {
  title: string;
  note: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  isLoading?: boolean;
}

export const AutoRenewRow: FC<AutoRenewRowProps> = ({
  title,
  note,
  checked,
  onToggle,
  isLoading,
}) => (
  <Flex justify="space-between" align="flex-start" gap={16} width="100%">
    <Flex direction="column" gap={4}>
      <Typography $fontSize={14} $fontWeight="medium">
        {title}
      </Typography>
      <Typography $fontSize={12} color="muted">
        {note}
      </Typography>
    </Flex>
    <Toggle checked={checked} onToggle={onToggle} isLoading={isLoading} />
  </Flex>
);

AutoRenewRow.defaultProps = {
  isLoading: false,
};
