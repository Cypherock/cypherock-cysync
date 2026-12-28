import './__helpers__/setup';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  jest,
  test,
} from '@jest/globals';
import React from 'react';

import { fireEvent, render, screen } from './__helpers__/react';

import { BreadcrumbDropdown, Dropdown } from '../src';
import { DropdownMenu } from '../src/components/molecules/FloatingMenu/DropdownMenu';

class ResizeObserverMock {
  observe = jest.fn();

  unobserve = jest.fn();

  disconnect = jest.fn();
}

const originalResizeObserver = window.ResizeObserver;

beforeAll(() => {
  window.ResizeObserver =
    ResizeObserverMock as unknown as typeof ResizeObserver;
});

afterAll(() => {
  window.ResizeObserver = originalResizeObserver;
});

describe('Dropdown keyboard and state safety', () => {
  const sampleItems = [
    { id: 'btc', text: 'Bitcoin' },
    { id: 'eth', text: 'Ethereum', disabled: true },
    { id: 'sol', text: 'Solana' },
  ];

  test('does not crash when pressing Enter with no search matches', () => {
    const onChange = jest.fn();

    render(
      <Dropdown
        items={sampleItems}
        searchText="Search coin"
        placeholderText="Select coin"
        onChange={onChange}
        noVirtualization
      />,
    );

    const input = screen.getByPlaceholderText('Select coin');
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: 'zzz' } });

    expect(screen.getByText('No data found')).toBeInTheDocument();
    expect(() => fireEvent.keyDown(input, { key: 'Enter' })).not.toThrow();
    expect(onChange).not.toHaveBeenCalled();
  });

  test('does not crash when pressing ArrowDown or ArrowUp on empty search results followed by Enter', () => {
    const onChange = jest.fn();

    render(
      <Dropdown
        items={sampleItems}
        searchText="Search coin"
        placeholderText="Select coin"
        onChange={onChange}
        noVirtualization
      />,
    );

    const input = screen.getByPlaceholderText('Select coin');
    fireEvent.click(input);
    fireEvent.change(input, { target: { value: 'no-match' } });

    expect(() => {
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'Enter' });
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      fireEvent.keyDown(input, { key: 'Enter' });
    }).not.toThrow();
    expect(onChange).not.toHaveBeenCalled();
  });

  test('does not select disabled items via Enter key', () => {
    const onChange = jest.fn();

    render(
      <Dropdown
        items={sampleItems}
        searchText="Search coin"
        placeholderText="Select coin"
        onChange={onChange}
        noVirtualization
      />,
    );

    const input = screen.getByPlaceholderText('Select coin');
    fireEvent.click(input);
    // Index 0 = Bitcoin, Index 1 = Ethereum (disabled)
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onChange).not.toHaveBeenCalled();
  });

  test('selects an enabled item via keyboard navigation and wires listbox ARIA attributes', () => {
    const onChange = jest.fn();

    render(
      <Dropdown
        items={sampleItems}
        searchText="Search coin"
        placeholderText="Select coin"
        onChange={onChange}
        noVirtualization
      />,
    );

    const input = screen.getByPlaceholderText('Select coin');
    fireEvent.click(input);

    const listbox = screen.getByRole('listbox');
    expect(listbox.id).toBeTruthy();
    expect(input).toHaveAttribute('aria-controls', listbox.id);
    expect(input).toHaveAttribute('aria-expanded', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const activeId = input.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    expect(document.getElementById(activeId!)).toHaveAttribute(
      'role',
      'option',
    );

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('btc');
  });

  test('does not mutate memoized selectedItems set in multi-select mode when controlled externally', () => {
    const onChange = jest.fn();

    render(
      <Dropdown
        items={sampleItems}
        searchText="Search coin"
        placeholderText="Select coin"
        isMultiSelect
        selectedItems={['btc']}
        onChange={onChange}
        noVirtualization
      />,
    );

    // Open dropdown by clicking the displayed selected item
    fireEvent.click(screen.getByText('Bitcoin'));

    // Click Solana twice without parent updating selectedItems prop
    fireEvent.click(screen.getByText('Solana'));
    fireEvent.click(screen.getByText('Solana'));

    expect(onChange).toHaveBeenNthCalledWith(1, ['btc', 'sol']);
    expect(onChange).toHaveBeenNthCalledWith(2, ['btc', 'sol']);
  });
});

describe('BreadcrumbDropdown keyboard and empty-state safety', () => {
  const options = [
    { id: 'wallet-1', text: 'Main Wallet', checkType: 'radio' },
    { id: 'wallet-2', text: 'Savings Wallet', checkType: 'radio' },
  ];

  test('does not crash when pressing Enter immediately after opening', () => {
    const setSelectedItem = jest.fn();

    render(
      <BreadcrumbDropdown
        displayNode="Main Wallet"
        dropdown={options}
        selectedItem="wallet-1"
        setSelectedItem={setSelectedItem}
      />,
    );

    fireEvent.click(screen.getByText('Main Wallet'));
    expect(() => fireEvent.keyDown(window, { key: 'Enter' })).not.toThrow();
    expect(setSelectedItem).not.toHaveBeenCalled();
  });

  test('does not render a literal 0 when dropdown list is empty', () => {
    const setSelectedItem = jest.fn();

    const { container } = render(
      <BreadcrumbDropdown
        displayNode="Empty"
        dropdown={[]}
        selectedItem=""
        setSelectedItem={setSelectedItem}
      />,
    );

    fireEvent.click(screen.getByText('Empty'));
    expect(container.textContent).not.toContain('0');
  });

  test('moves focus with ArrowDown and selects focused option on Enter', () => {
    const setSelectedItem = jest.fn();

    render(
      <BreadcrumbDropdown
        displayNode="Main Wallet"
        dropdown={options}
        selectedItem="wallet-1"
        setSelectedItem={setSelectedItem}
      />,
    );

    fireEvent.click(screen.getByText('Main Wallet'));
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });

    const secondOption = document.getElementById('wallet-2');
    expect(secondOption).toBeTruthy();
    expect(document.activeElement).toBe(secondOption);

    fireEvent.keyDown(window, { key: 'Enter' });
    expect(setSelectedItem).toHaveBeenCalledWith('wallet-2');
  });
});

describe('DropdownMenu hooks stability', () => {
  const menuItems = [
    { id: 'w1', text: 'Wallet 1' },
    { id: 'w2', text: 'Wallet 2' },
  ];

  test('does not throw a hooks order error when toggling isOpen', () => {
    const setIsOpen = jest.fn();

    const { rerender } = render(
      <DropdownMenu
        items={menuItems}
        selectedItem="w1"
        isOpen={false}
        setIsOpen={setIsOpen}
      />,
    );

    expect(() =>
      rerender(
        <DropdownMenu
          items={menuItems}
          selectedItem="w1"
          isOpen
          setIsOpen={setIsOpen}
        />,
      ),
    ).not.toThrow();

    expect(() =>
      rerender(
        <DropdownMenu
          items={menuItems}
          selectedItem="w1"
          isOpen={false}
          setIsOpen={setIsOpen}
        />,
      ),
    ).not.toThrow();
  });

  test('does not throw a hooks order error when items transition from empty to populated while open', () => {
    const setIsOpen = jest.fn();

    const { rerender } = render(
      <DropdownMenu
        items={[]}
        selectedItem={undefined}
        isOpen
        setIsOpen={setIsOpen}
      />,
    );

    expect(() =>
      rerender(
        <DropdownMenu
          items={menuItems}
          selectedItem="w1"
          isOpen
          setIsOpen={setIsOpen}
        />,
      ),
    ).not.toThrow();
  });
});
