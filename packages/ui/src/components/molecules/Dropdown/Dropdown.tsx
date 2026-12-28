import lodash from 'lodash';
import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as Virtualize from 'react-virtualized/dist/umd/react-virtualized';
import { useTheme } from 'styled-components';

import {
  DropDownListContainer,
  DropdownContainer,
  DropdownListItem,
  IconContainer,
} from './DropdownStyles';

import {
  NotFound,
  searchIcon,
  triangleGreyIcon,
  triangleInverseIcon,
} from '../../../assets';
import { Flex, Image, LangDisplay, Typography } from '../../atoms';
import {
  handleClickOutside,
  handleEscapeKey,
  handleKeyDown,
  searchInItems,
} from '../../utils';
import { DropDownItem, DropDownItemProps } from '../DropDownItem';
import { Input } from '../Input';

interface DropdownProps {
  items: DropDownItemProps[];
  searchText: string;
  placeholderText: string;
  noLeftImageInList?: boolean;
  leftImage?: React.ReactNode;
  disabled?: boolean;
  tabIndex?: number;
  autoFocus?: boolean;
  noVirtualization?: boolean;
}

interface SingleSelectDropdownProps extends DropdownProps {
  onChange?: (selectedItemId: string | undefined) => void;
  isMultiSelect?: false;
  selectedItem?: string | undefined | null;
}

interface MultiSelectDropdownProps extends DropdownProps {
  onChange?: (selectedItemIds: string[]) => void;
  isMultiSelect: true;
  selectedItems?: (string | undefined | null)[];
}

export const Dropdown: React.FC<
  SingleSelectDropdownProps | MultiSelectDropdownProps
> = ({
  items: dropdownItemsList,
  searchText,
  noLeftImageInList,
  placeholderText,
  disabled = false,
  leftImage,
  tabIndex,
  autoFocus,
  noVirtualization,
  ...props
}) => {
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isClicked, setIsClicked] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<DropDownItemProps[]>(dropdownItemsList);

  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const listboxId = `dropdown-list-${useId()}`;

  const selectedItemIdsSet = useMemo(
    () =>
      new Set(
        lodash.compact(
          props.isMultiSelect ? props.selectedItems : [props.selectedItem],
        ),
      ),
    [
      props.isMultiSelect,
      props.isMultiSelect ? props.selectedItems : props.selectedItem,
    ],
  );

  const listRef = useRef<HTMLDivElement | null>(null);

  const onChange = useCallback(
    (ids: string[]) => {
      if (props.onChange === undefined) return;
      if (props.isMultiSelect) {
        props.onChange(ids);
      } else {
        props.onChange(ids[0]);
      }
    },
    [props.onChange, props.isMultiSelect],
  );

  const toggleDropdown = useCallback(() => {
    if (disabled) return;
    setIsOpen(!isOpen);
    if (isOpen) setIsClicked(true);
  }, [isOpen, disabled]);

  const handleCheckedChange = useCallback(
    (id: string) => {
      const targetItem = items.find(item => item.id === id);
      if (targetItem?.disabled) return;

      if (!props.isMultiSelect) {
        toggleDropdown();
        onChange([id]);
        return;
      }

      // Clone the memoized Set so uncontrolled/rejected updates cannot mutate cached props state
      const nextSelectedIds = new Set(selectedItemIdsSet);
      if (nextSelectedIds.has(id)) nextSelectedIds.delete(id);
      else nextSelectedIds.add(id);

      onChange(Array.from(nextSelectedIds));
    },
    [items, props.isMultiSelect, selectedItemIdsSet, onChange, toggleDropdown],
  );

  const selectedItems: DropDownItemProps[] = useMemo(
    () =>
      lodash.compact(
        items.filter(
          item =>
            item &&
            !item.disabled &&
            item.id &&
            selectedItemIdsSet.has(item.id),
        ),
      ),
    [items, selectedItemIdsSet],
  );

  const filteredItems = useMemo(
    () => searchInItems(items, search),
    [items, search],
  );

  const handleInputChange = useCallback(
    (value: string) => {
      if (!isOpen) toggleDropdown();
      setSearch(value);
      const nextMatches = searchInItems(items, value);
      setFocusedIndex(nextMatches.length > 0 ? 0 : null);
    },
    [isOpen, items, toggleDropdown],
  );

  useEffect(() => {
    if (filteredItems.length === 0) {
      setFocusedIndex(null);
    } else if (focusedIndex !== null && focusedIndex >= filteredItems.length) {
      setFocusedIndex(filteredItems.length - 1);
    }
  }, [filteredItems.length, focusedIndex]);

  const sortItems = useCallback(
    (_items: DropDownItemProps[]) => {
      if (!props.isMultiSelect) return _items;
      const _selectedItems: DropDownItemProps[] = [];
      const _unselectedItems: DropDownItemProps[] = [];
      const _disabledItems: DropDownItemProps[] = [];
      _items.forEach(item => {
        if (selectedItemIdsSet.has(item.id!)) _selectedItems.push(item);
        else if (!item.disabled) _unselectedItems.push(item);
        else _disabledItems.push(item);
      });
      return [_selectedItems, _unselectedItems, _disabledItems].flat();
    },
    [selectedItemIdsSet, props.isMultiSelect],
  );

  useEffect(() => {
    setItems(sortItems);
  }, [search]);

  const conditionallySortItems = useCallback(() => {
    if (isOpen) return;
    setItems(sortItems);
  }, [isOpen, sortItems]);

  const updateSortedItems = useCallback(
    (_dropdownItemsList: DropDownItemProps[]) => {
      const dropdownItemsMap = new Map<string | undefined, DropDownItemProps>(
        _dropdownItemsList.map(item => [item.id, item]),
      );
      return (_items: DropDownItemProps[]) => {
        if (!props.isMultiSelect) return _dropdownItemsList;

        const sortedItems = lodash.compact(
          _items.map(a => dropdownItemsMap.get(a.id)),
        );

        const includedItemIds = new Set(sortedItems.map(a => a.id));
        const aditionalItems = _dropdownItemsList.filter(
          a => !includedItemIds.has(a.id),
        );

        return [sortedItems, aditionalItems].flat();
      };
    },
    [props.isMultiSelect],
  );

  useEffect(() => {
    setItems(updateSortedItems(dropdownItemsList));
    conditionallySortItems();
  }, [dropdownItemsList, updateSortedItems, conditionallySortItems]);

  useEffect(conditionallySortItems, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    } else {
      setSearch('');
      if (isClicked) containerRef.current?.focus();
      setFocusedIndex(null);
    }
  }, [isOpen]);

  const handleDropDownContainerClick = useCallback(() => {
    if (isOpen) return;
    toggleDropdown();
  }, [isOpen, toggleDropdown]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const theme = useTheme();

  useEffect(() => {
    const escapeKeyHandler = handleEscapeKey(isOpen, setIsOpen);

    const clickOutsideHandler = handleClickOutside(setIsOpen, containerRef);

    window.addEventListener('keydown', escapeKeyHandler, { capture: true });
    window.addEventListener('click', clickOutsideHandler);

    return () => {
      window.removeEventListener('keydown', escapeKeyHandler, {
        capture: true,
      });
      window.removeEventListener('click', clickOutsideHandler);
    };
  }, [isOpen, setIsOpen, containerRef]);

  const selectionCount = selectedItems.length;
  const baseHeight = useMemo(
    () =>
      filteredItems.some(item => item.showRightTextOnBottom && item.rightText)
        ? 69
        : 53,
    [filteredItems],
  );

  const showAbove = useMemo(() => {
    if (!isOpen) return false;

    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return false;

    const viewportHeight = window.innerHeight;
    const dropdownHeight = Math.min(filteredItems.length, 4) * baseHeight + 32; // same as used in virtualized list
    const spaceBelow = viewportHeight - containerRect.bottom;
    const spaceAbove = containerRect.top;

    return spaceBelow < dropdownHeight && spaceAbove > dropdownHeight;
  }, [isOpen, filteredItems.length, baseHeight]);

  const rowRenderer = useCallback(
    ({ index, style }: any) => {
      const item = filteredItems[index];
      const itemId = item.id ?? '';
      const isItemFocused: boolean = focusedIndex === index;
      const isItemSelected: boolean = selectedItemIdsSet.has(item.id!);
      return (
        <DropdownListItem
          style={style}
          key={itemId || `${listboxId}-item-${index}`}
          id={`${listboxId}-item-${index}`}
          role="option"
          aria-selected={isItemSelected}
          onMouseEnter={() => setFocusedIndex(index)}
          onFocus={() => setFocusedIndex(index)}
          $isFocused={isItemFocused}
          $cursor={item.disabled ? 'not-allowed' : 'pointer'}
        >
          <DropDownItem
            {...item}
            checked={isItemSelected}
            onCheckedChange={handleCheckedChange}
            id={item.id}
            checkType={props.isMultiSelect ? 'checkbox' : 'radio'}
            leftImage={noLeftImageInList ? undefined : item.leftImage}
            $isFocused={isItemFocused}
            disabled={item.disabled}
          />
        </DropdownListItem>
      );
    },
    [
      filteredItems,
      focusedIndex,
      selectedItemIdsSet,
      props.isMultiSelect,
      noLeftImageInList,
      handleCheckedChange,
      listboxId,
    ],
  );

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      if (autoFocus) {
        containerRef.current?.focus();
      }
    });

    return () => window.clearTimeout(timerId);
  }, [autoFocus]);

  return (
    <DropdownContainer
      ref={containerRef}
      $isOpen={isOpen || isHovered}
      disabled={disabled}
      onClick={handleDropDownContainerClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onKeyDown={handleKeyDown(
        isOpen,
        toggleDropdown,
        setFocusedIndex,
        props.isMultiSelect ?? false,
        focusedIndex,
        handleCheckedChange,
        filteredItems,
        listRef,
      )}
      tabIndex={disabled ? undefined : tabIndex ?? 0}
    >
      {selectedItems[0] && !isOpen ? (
        <DropDownItem
          {...selectedItems[0]}
          $borderRadius={8}
          checked={selectionCount > 0}
          onClick={toggleDropdown}
          $restrictedItem
          text={selectedItems[0].text}
          leftImage={selectedItems[0].leftImage}
          rightText={selectedItems[0].rightText}
          $hasRightText={!!selectedItems[0].rightText}
          $parentId={selectedItems[0].$parentId}
          tag={selectionCount > 1 ? `+${selectionCount - 1}` : undefined}
          color="white"
          tagType="gold"
          isShowCase
        />
      ) : (
        <Input
          type="text"
          ref={inputRef}
          value={search}
          name="choose"
          onChange={handleInputChange}
          onKeyDown={handleKeyDown(
            isOpen,
            toggleDropdown,
            setFocusedIndex,
            props.isMultiSelect ?? false,
            focusedIndex,
            handleCheckedChange,
            filteredItems,
            listRef,
          )}
          $bgColor={
            disabled
              ? theme?.palette.background.separatorSecondary
              : theme?.palette.background.separatorSecondary
          }
          placeholder={isOpen ? searchText : placeholderText}
          disabled={disabled}
          aria-expanded={isOpen}
          aria-owns={isOpen ? listboxId : undefined}
          aria-controls={isOpen ? listboxId : undefined}
          aria-haspopup="listbox"
          aria-activedescendant={
            isOpen && focusedIndex !== null && filteredItems[focusedIndex]
              ? `${listboxId}-item-${focusedIndex}`
              : undefined
          }
          leftImage={leftImage}
          utilProps={{ $minHeight: '53px' }}
        />
      )}
      <IconContainer>
        {disabled ? (
          <Image src={triangleGreyIcon} alt="triangle icon" />
        ) : (
          <Image
            src={isOpen ? searchIcon : triangleInverseIcon}
            alt={isOpen ? 'Search Icon' : 'Dropdown Icon'}
          />
        )}
      </IconContainer>

      {isOpen &&
        filteredItems.length > 0 &&
        (noVirtualization ? (
          <DropDownListContainer
            ref={listRef}
            id={listboxId}
            role="listbox"
            $cursor={disabled ? 'not-allowed' : 'default'}
            $showAbove={showAbove}
          >
            {filteredItems.map((_, index) => rowRenderer({ index }))}
          </DropDownListContainer>
        ) : (
          <DropDownListContainer
            ref={listRef}
            id={listboxId}
            role="listbox"
            height={baseHeight * Math.min(filteredItems.length, 4) + 32}
            $maxHeight={244}
            $cursor={disabled ? 'not-allowed' : 'default'}
            $showAbove={showAbove}
          >
            <Virtualize.AutoSizer style={{ width: '100%' }}>
              {({ width, height }: any) => (
                <Virtualize.List
                  height={height}
                  width={width}
                  rowCount={filteredItems.length}
                  rowHeight={baseHeight}
                  rowRenderer={rowRenderer}
                  scrollToIndex={focusedIndex}
                  overscanRowCount={10}
                  style={{ outline: 'none' }}
                />
              )}
            </Virtualize.AutoSizer>
          </DropDownListContainer>
        ))}

      {isOpen && filteredItems.length === 0 && (
        <DropDownListContainer $cursor="default" $showAbove={showAbove}>
          <Flex
            justify="center"
            align="center"
            direction="row"
            gap={16}
            px={3}
            py={2}
          >
            <NotFound height={22} width={22} />
            <Typography color="muted">
              <LangDisplay text="No data found" />
            </Typography>
          </Flex>
        </DropDownListContainer>
      )}
    </DropdownContainer>
  );
};
