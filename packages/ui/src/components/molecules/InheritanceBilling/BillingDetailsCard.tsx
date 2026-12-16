import React, { FC } from 'react';

import { Button, Flex, Typography, TypographyColor } from '../../atoms';
import { DetailField, DetailsCard } from '../DetailsCard';

export type BillingStatusVariant = 'success' | 'error' | 'muted';

export interface BillingAction {
  text: string;
  onClick: () => void;
  disabled?: boolean;
}

export interface BillingDetailsCardProps {
  title: string;
  statusText: string;
  statusVariant: BillingStatusVariant;
  fields: DetailField[];
  actions?: BillingAction[];
  secondaryAction?: BillingAction;
}

const statusColorMap: Record<BillingStatusVariant, TypographyColor> = {
  success: 'success',
  error: 'error',
  muted: 'muted',
};

export const BillingDetailsCard: FC<BillingDetailsCardProps> = ({
  title,
  statusText,
  statusVariant,
  fields,
  actions,
  secondaryAction,
}) => {
  const hasActions = Boolean(actions?.length) || Boolean(secondaryAction);

  return (
    <DetailsCard
      headerText={title}
      headerTrailing={
        <Typography $fontSize={12} color={statusColorMap[statusVariant]}>
          {statusText}
        </Typography>
      }
      fields={fields}
      actions={
        hasActions ? (
          <Flex justify="space-between" align="center" width="100%" px={2}>
            <Flex gap={24} align="center">
              {actions?.map(action => (
                <Button
                  key={action.text}
                  variant="text"
                  onClick={action.onClick}
                  disabled={action.disabled}
                >
                  <Typography $fontSize={14} color="gold">
                    {action.text}
                  </Typography>
                </Button>
              ))}
            </Flex>
            {secondaryAction && (
              <Button
                variant="text"
                onClick={secondaryAction.onClick}
                disabled={secondaryAction.disabled}
              >
                <Typography $fontSize={14} color="muted">
                  {secondaryAction.text}
                </Typography>
              </Button>
            )}
          </Flex>
        ) : undefined
      }
    />
  );
};

BillingDetailsCard.defaultProps = {
  actions: undefined,
  secondaryAction: undefined,
};
