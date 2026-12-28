import React, { FC, ReactNode, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';

import { ListItemDropdown } from '..';
import { DropdownArrow } from '../../../assets';
import { Flex, Typography, Tooltip } from '../../atoms';
import { useOverflow } from '../../../hooks';

export interface BreadcrumbDropdownItem {
  id: string;
  text?: string;
  icon?: ReactNode;
  displayNode?: ReactNode;
  checkType?: string;
}

export interface BreadcrumbDropdownProps {
  displayNode: ReactNode;
  dropdown?: BreadcrumbDropdownItem[];
  selectedItem: string;
  setSelectedItem: (id: string) => void;
}

const DropDownWrapper = styled.div`
  position: relative;
  cursor: pointer;
  display: flex;
  gap: 12px;
  align-items: center;
  min-width: 0;
`;

const DisplayNodeContainer = styled.div`
  min-width: 0;
  overflow: hidden;
  display: flex;
  align-items: center;

  * {
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
  }
`;

const ListItemWrapper = styled.div`
  display: inline-flex;
  position: absolute;
  z-index: 1000;
  padding: 24px 0px;
  flex-direction: column;
  align-items: flex-start;
  border-radius: 8px;
  background: ${({ theme }) => theme.palette.background.separatorSecondary};
  width: 276px;
  max-height: 240px;
  top: calc(100% + 10px);
  left: 0;
  overflow-y: scroll;
  overflow-x: hidden;
`;

export const BreadcrumbDropdown: FC<BreadcrumbDropdownProps> = ({
  displayNode,
  dropdown,
  selectedItem,
  setSelectedItem,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const { isOverflowing, ref: overflowRef } = useOverflow({ ofChild: true });

  const dropdownState = () => setIsOpen(!isOpen);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLDivElement>(null);

  const handleRadioCheckChange = (itemId: string) => {
    setSelectedItem(itemId);
    setIsOpen(!isOpen);
  };

  const closeDropdown = () => {
    setIsOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      closeDropdown();
    }

    if (isOpen) {
      if (event.key === 'Enter') {
        // Guard against focusedIndex === -1 (initial state) or out-of-bounds index
        const focusedItem = dropdown?.[focusedIndex];
        if (focusedItem) {
          event.preventDefault();
          setSelectedItem(focusedItem.id);
          setIsOpen(false);
        }
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (!dropdown || dropdown.length === 0) return;
        setFocusedIndex(prevIndex =>
          Math.min(prevIndex + 1, dropdown.length - 1),
        );
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (!dropdown || dropdown.length === 0) return;
        setFocusedIndex(prevIndex => Math.max(prevIndex - 1, 0));
      }
    }
  };

  const handleClickOutside = (event: MouseEvent) => {
    if (
      dropdownRef.current &&
      !dropdownRef.current.contains(event.target as Element) &&
      buttonRef.current &&
      !buttonRef.current.contains(event.target as Element)
    ) {
      closeDropdown();
    }
  };

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!dropdown || dropdown.length === 0) {
      setFocusedIndex(-1);
    } else if (focusedIndex >= dropdown.length) {
      setFocusedIndex(dropdown.length - 1);
    }
  }, [dropdown, focusedIndex]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, dropdown, focusedIndex]);

  useEffect(() => {
    if (!isOpen) {
      setFocusedIndex(-1);
    }
  }, [isOpen]);

  return (
    <DropDownWrapper ref={buttonRef} onClick={dropdownState}>
      <Flex gap={16} align="center" $minWidth="0px">
        <DisplayNodeContainer>
          {typeof displayNode === 'string' ? (
            <Tooltip text={displayNode} isActive={isOverflowing}>
              <div ref={overflowRef}>
                <Typography
                  variant="div"
                  $fontSize={16}
                  $fontWeight="medium"
                  $textOverflow="ellipsis"
                  $whiteSpace="nowrap"
                >
                  {displayNode}
                </Typography>
              </div>
            </Tooltip>
          ) : (
            displayNode
          )}
        </DisplayNodeContainer>
        <DropdownArrow style={{ flexShrink: 0 }} />
      </Flex>
      {isOpen && dropdown && dropdown.length > 0 && (
        <ListItemWrapper ref={dropdownRef} onClick={e => e.stopPropagation()}>
          {dropdown.map((item, index) => (
            <ListItemDropdown
              key={item.id}
              text={item.text}
              displayNode={item.displayNode}
              icon={item.icon}
              checkType={item.checkType}
              checked={selectedItem === item.id}
              onChange={() => handleRadioCheckChange(item.id)}
              focused={index === focusedIndex}
              id={item.id}
            />
          ))}
        </ListItemWrapper>
      )}
    </DropDownWrapper>
  );
};

BreadcrumbDropdown.defaultProps = {
  dropdown: [],
};
