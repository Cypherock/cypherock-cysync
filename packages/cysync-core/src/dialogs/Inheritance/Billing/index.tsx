import { BlurOverlay } from '@cypherock/cysync-ui';
import React, { FC } from 'react';

import { ErrorHandlerDialog } from '~/components';

import {
  InheritanceBillingDialogProps,
  InheritanceBillingDialogProvider,
  useInheritanceBillingDialog,
} from './context';
import { Confirm, Success, Waiting } from './Steps';

export * from './context';

const stepComponents = {
  confirm: Confirm,
  waiting: Waiting,
  success: Success,
} as const;

const InheritanceBilling: FC = () => {
  const { step, unhandledError, onClose, onRetry } =
    useInheritanceBillingDialog();

  const Step = stepComponents[step];

  return (
    <BlurOverlay>
      <ErrorHandlerDialog
        onClose={onClose}
        error={unhandledError}
        onRetry={onRetry}
        showCloseButton
        noDelay
      >
        <Step />
      </ErrorHandlerDialog>
    </BlurOverlay>
  );
};

export const InheritanceBillingDialog: FC<
  InheritanceBillingDialogProps
> = props => (
  <InheritanceBillingDialogProvider {...props}>
    <InheritanceBilling />
  </InheritanceBillingDialogProvider>
);
