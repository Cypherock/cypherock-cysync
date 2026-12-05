import {
  Image,
  InformationIcon,
  LangDisplay,
  RadioButton,
  ShieldCheck,
  Typography,
  triangleInverseIcon,
  useTheme,
} from '@cypherock/cysync-ui';
import React, { useEffect, useRef, useState } from 'react';
import styled, { css } from 'styled-components';

import { selectLanguage, useAppSelector } from '~/store';

const PUBLIC_ID = 'public';
const PRIVATE_ID = 'private';

const goldBorder = css`
  position: relative;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    padding: 1px;
    border-radius: 8px;
    background: linear-gradient(90deg, #e9b873 0%, #fedd8f 37%, #b78d51 100%);
    -webkit-mask: linear-gradient(#fff 0 0) content-box,
      linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    pointer-events: none;
  }
`;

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

const Trigger = styled.div<{ $open: boolean; $disabled: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  font-size: 16px;
  border-radius: 8px;
  box-sizing: border-box;
  cursor: ${({ $disabled }) => ($disabled ? 'default' : 'pointer')};
  background-color: ${({ theme }) =>
    theme.palette.background.separatorSecondary};
  border: 1px solid #39322c;
  ${({ $open }) => $open && goldBorder}
`;

const TriggerValue = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Panel = styled.div`
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 10;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px;
  border-radius: 8px;
  box-shadow: ${({ theme }) => theme.shadow.popup};
  background-color: ${({ theme }) => theme.palette.background.container};
`;

const Option = styled.div<{ $selected: boolean; $disabled: boolean }>`
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 8px;
  box-sizing: border-box;
  cursor: ${({ $disabled }) => ($disabled ? 'not-allowed' : 'pointer')};
  opacity: ${({ $disabled }) => ($disabled ? 0.5 : 1)};
  background-color: ${({ theme }) =>
    theme.palette.background.separatorSecondary};
  border: 1px solid
    ${({ $selected }) => ($selected ? 'transparent' : '#39322C')};
  ${({ $selected }) => $selected && goldBorder}
`;

const RadioWrap = styled.div`
  padding-top: 3px;
`;

const OptionTitle = styled.span`
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 14px;
  line-height: 100%;
  letter-spacing: 0%;
  color: #ffffff;
`;

const OptionDescription = styled.div`
  margin-top: 6px;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 12px;
  line-height: 18px;
  letter-spacing: 0%;
  color: #8b8682;
  text-align: left;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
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
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onClickOutside = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const options = [
    {
      id: PUBLIC_ID,
      title: text.public,
      description: text.publicDescription,
      disabled: false,
    },
    {
      id: PRIVATE_ID,
      title: text.private,
      description: isPrivateSupported
        ? text.privateDescription
        : text.unavailable,
      disabled: !isPrivateSupported,
    },
  ];
  const selectedId = isPrivate ? PRIVATE_ID : PUBLIC_ID;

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
      <Wrapper ref={wrapperRef}>
        <Trigger
          $open={isOpen}
          $disabled={!!disabled}
          onClick={() => !disabled && setIsOpen(open => !open)}
        >
          <TriggerValue>
            {isPrivate && <ShieldCheck width={18} height={18} />}
            <Typography variant="span" color="white" $fontSize={16}>
              <LangDisplay
                text={isPrivate ? text.selectedPrivate : text.selectedPublic}
              />
            </Typography>
          </TriggerValue>
          <Image src={triangleInverseIcon} alt="Dropdown Icon" />
        </Trigger>
        {isOpen && (
          <Panel role="listbox">
            {options.map(option => (
              <Option
                key={option.id}
                role="option"
                aria-selected={option.id === selectedId}
                $selected={option.id === selectedId}
                $disabled={option.disabled}
                onClick={() => {
                  if (option.disabled) return;
                  onSelect(option.id === PRIVATE_ID);
                  setIsOpen(false);
                }}
              >
                <RadioWrap>
                  <RadioButton
                    checked={option.id === selectedId}
                    disabled={option.disabled}
                  />
                </RadioWrap>
                <div>
                  <TitleRow>
                    {option.id === PRIVATE_ID && (
                      <ShieldCheck width={16} height={16} />
                    )}
                    <OptionTitle>
                      <LangDisplay text={option.title} />
                    </OptionTitle>
                  </TitleRow>
                  <OptionDescription>
                    <LangDisplay text={option.description} />
                  </OptionDescription>
                </div>
              </Option>
            ))}
          </Panel>
        )}
      </Wrapper>
    </>
  );
};

PrivateSendDropdown.defaultProps = {
  disabled: false,
};
