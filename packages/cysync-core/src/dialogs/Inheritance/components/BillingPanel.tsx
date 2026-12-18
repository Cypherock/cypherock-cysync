import {
  BillingSummary,
  BillingSummaryRow,
  Button,
  ConfettiBlast,
  Container,
  DialogBox,
  DialogBoxBody,
  DialogBoxFooter,
  goldTick,
  Image,
  LangDisplay,
  Throbber,
  Typography,
} from '@cypherock/cysync-ui';
import React, { FC, ReactNode } from 'react';

export interface BillingPanelButton {
  text: string;
  onClick: () => void;
  isLoading?: boolean;
  disabled?: boolean;
}

export interface BillingPanelProps {
  variant: 'waiting' | 'success' | 'plain';
  title: string;
  subtext?: string;
  rows?: BillingSummaryRow[];
  footnote?: string;
  children?: ReactNode;
  primaryButton?: BillingPanelButton;
  secondaryButton?: BillingPanelButton;
  width?: number;
  withConfetti?: boolean;
}

export const BillingPanel: FC<BillingPanelProps> = ({
  variant,
  title,
  subtext,
  rows,
  footnote,
  children,
  primaryButton,
  secondaryButton,
  width,
  withConfetti,
}) => (
  <DialogBox width={width} direction="column">
    {withConfetti && <ConfettiBlast />}
    <DialogBoxBody gap={32} direction="column" align="center" px={5} py={4}>
      {variant === 'waiting' && <Throbber size={48} strokeWidth={4} />}
      {variant === 'success' && <Image src={goldTick} alt="Success" />}
      <Container display="flex" direction="column" gap={4}>
        <Typography variant="h5" $textAlign="center">
          <LangDisplay text={title} />
        </Typography>
        {subtext && (
          <Typography $fontSize={16} color="muted" $textAlign="center">
            <LangDisplay text={subtext} />
          </Typography>
        )}
      </Container>
      {rows && rows.length > 0 && <BillingSummary rows={rows} />}
      {children}
      {footnote && (
        <Typography $fontSize={12} color="muted" $textAlign="center">
          <LangDisplay text={footnote} />
        </Typography>
      )}
    </DialogBoxBody>
    {(primaryButton ?? secondaryButton) && (
      <DialogBoxFooter px={5} py={4}>
        {secondaryButton && (
          <Button
            variant="secondary"
            onClick={secondaryButton.onClick}
            disabled={secondaryButton.disabled}
            isLoading={secondaryButton.isLoading}
          >
            <LangDisplay text={secondaryButton.text} />
          </Button>
        )}
        {primaryButton && (
          <Button
            variant="primary"
            onClick={primaryButton.onClick}
            disabled={primaryButton.disabled}
            isLoading={primaryButton.isLoading}
          >
            <LangDisplay text={primaryButton.text} />
          </Button>
        )}
      </DialogBoxFooter>
    )}
  </DialogBox>
);

BillingPanel.defaultProps = {
  subtext: undefined,
  rows: undefined,
  footnote: undefined,
  children: undefined,
  primaryButton: undefined,
  secondaryButton: undefined,
  width: 800,
  withConfetti: false,
};
