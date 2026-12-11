import {
  InformationIcon,
  LangDisplay,
  ShieldCheck,
  Typography,
  useTheme,
} from '@cypherock/cysync-ui';
import React from 'react';
import styled, { css, keyframes } from 'styled-components';

import { selectLanguage, useAppSelector } from '~/store';

const goldGradient =
  'linear-gradient(90deg, #e9b873 0%, #fedd8f 37%, #b78d51 100%)';
const SELECTED_TEXT = '#27221d';
const MUTED_TEXT = '#8b8682';

const LabelRow = styled.div`
  display: flex;
  align-items: center;
  align-self: flex-start;
  justify-content: flex-start;
  gap: 8px;
  width: 100%;
`;

const InfoButton = styled.button`
  display: flex;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
`;

const Wrapper = styled.div`
  position: relative;
  width: 100%;
`;

const Frame = styled.div`
  overflow: hidden;
  border-radius: 8px;
  box-sizing: border-box;
  background-color: ${({ theme }) =>
    theme.palette.background.separatorSecondary};
  border: 1px solid #39322c;
`;

const Segments = styled.div`
  display: flex;
  gap: 4px;
  padding: 4px;
`;

const Segment = styled.button<{ $selected: boolean; $disabled: boolean }>`
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px 16px;
  border: none;
  border-radius: 6px;
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 16px;
  line-height: 100%;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
  ${({ $selected }) =>
    $selected
      ? css`
          background: ${goldGradient};
          color: ${SELECTED_TEXT};
        `
      : css`
          background: transparent;
          color: ${MUTED_TEXT};
        `}
`;

const NewBadge = styled.span`
  position: absolute;
  top: -12px;
  right: 16px;
  z-index: 1;
  padding: 4px 10px;
  border-radius: 100px;
  background: ${goldGradient};
  color: ${SELECTED_TEXT};
  font-family: Poppins, sans-serif;
  font-weight: 600;
  font-size: 11px;
  line-height: 100%;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  pointer-events: none;
`;

const fadeIn = keyframes`
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
`;

const NoteBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  height: 37px;
  padding: 9px 12px;
  border-top: 1px solid #39322c;
  animation: ${fadeIn} 200ms ease-out;
`;

const NoteText = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 12px;
  line-height: 100%;
  letter-spacing: 0%;
  color: #ffffff;
  text-align: left;
`;

const NoteSpace = styled.div`
  height: 37px;
`;

interface PrivateSendDropdownProps {
  isPrivate: boolean;
  isPrivateSupported: boolean;
  disabled?: boolean;
  onSelect: (isPrivate: boolean) => void;
  onInfoClick: () => void;
}

export const PrivateSendDropdown: React.FC<PrivateSendDropdownProps> = ({
  isPrivate,
  isPrivateSupported,
  disabled,
  onSelect,
  onInfoClick,
}) => {
  const lang = useAppSelector(selectLanguage);
  const text = lang.strings.send.privateSend.dropdown;
  const theme = useTheme();

  const publicDisabled = !!disabled;
  const privateDisabled = !!disabled || !isPrivateSupported;
  const showNewBadge = isPrivateSupported && !isPrivate;
  const showNote = isPrivateSupported && isPrivate;
  const reserveNoteSpace = isPrivateSupported && !isPrivate;

  return (
    <>
      <LabelRow>
        <Typography variant="span" color="muted" $fontSize={13}>
          <LangDisplay text={text.label} />
        </Typography>
        <InfoButton type="button" onClick={onInfoClick}>
          <InformationIcon
            height={18}
            width={18}
            fill={theme.palette.border.gold}
          />
        </InfoButton>
      </LabelRow>
      <Wrapper>
        {showNewBadge && (
          <NewBadge>
            {'✦ '}
            <LangDisplay text={text.newBadge} />
          </NewBadge>
        )}
        <Frame role="radiogroup">
          <Segments>
            <Segment
              type="button"
              role="radio"
              aria-checked={!isPrivate}
              disabled={publicDisabled}
              $selected={!isPrivate}
              $disabled={publicDisabled}
              onClick={() => isPrivate && onSelect(false)}
            >
              <LangDisplay text={text.public} />
            </Segment>
            <Segment
              type="button"
              role="radio"
              aria-checked={isPrivate}
              title={isPrivateSupported ? undefined : text.unavailable}
              disabled={privateDisabled}
              $selected={isPrivate}
              $disabled={privateDisabled}
              onClick={() => !isPrivate && onSelect(true)}
            >
              <ShieldCheck
                width={18}
                height={18}
                stroke={isPrivate ? SELECTED_TEXT : MUTED_TEXT}
              />
              <LangDisplay text={text.private} />
            </Segment>
          </Segments>
          {showNote && (
            <NoteBar>
              <ShieldCheck width={16} height={16} />
              <NoteText>
                <LangDisplay text={text.privateFeeNote} />
              </NoteText>
            </NoteBar>
          )}
        </Frame>
        {reserveNoteSpace && <NoteSpace />}
      </Wrapper>
    </>
  );
};

PrivateSendDropdown.defaultProps = {
  disabled: false,
};
