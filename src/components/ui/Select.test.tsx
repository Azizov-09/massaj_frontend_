import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { Select } from './Select';

describe('Custom Select Component', () => {
  const options = [
    { value: 'all', label: 'Barcha usullar' },
    { value: 'cash', label: 'Naqd pul' },
    { value: 'card', label: 'Plastik karta' },
  ];

  it('renders with options and shows the selected label', () => {
    render(<Select options={options} value="card" />);
    expect(screen.getByRole('combobox')).toHaveTextContent('Plastik karta');
  });

  it('renders with children <option> tags accurately', () => {
    render(
      <Select value="CASH">
        <option value="">Barcha holatlar</option>
        <option value="CASH">Naqd</option>
        <option value="CARD">Karta</option>
      </Select>
    );
    expect(screen.getByRole('combobox')).toHaveTextContent('Naqd');
  });

  it('displays placeholder when value is empty', () => {
    render(
      <Select
        placeholder="Usulni tanlang"
        options={options}
        value=""
      />
    );
    expect(screen.getByRole('combobox')).toHaveTextContent('Usulni tanlang');
  });

  it('toggles dropdown listbox on trigger click', async () => {
    render(<Select options={options} value="all" />);
    const trigger = screen.getByRole('combobox');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.click(trigger);
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('calls onChange with event.target.value when an option is clicked', () => {
    const handleChange = vi.fn();
    render(<Select options={options} value="all" onChange={handleChange} />);

    fireEvent.click(screen.getByRole('combobox'));
    const listbox = screen.getByRole('listbox');
    const cardOption = within(listbox).getByText('Plastik karta');
    fireEvent.click(cardOption);

    expect(handleChange).toHaveBeenCalledTimes(1);
    expect(handleChange.mock.calls[0][0].target.value).toBe('card');
  });

  it('calls onValueChange callback if provided', () => {
    const handleValueChange = vi.fn();
    render(<Select options={options} value="all" onValueChange={handleValueChange} />);

    fireEvent.click(screen.getByRole('combobox'));
    const listbox = screen.getByRole('listbox');
    const cashOption = within(listbox).getByText('Naqd pul');
    fireEvent.click(cashOption);

    expect(handleValueChange).toHaveBeenCalledWith('cash');
  });

  it('keeps a portal option mounted through the real pointer event sequence', () => {
    const handleValueChange = vi.fn();
    render(<Select options={options} value="all" onValueChange={handleValueChange} />);
    fireEvent.click(screen.getByRole('combobox'));
    const cardOption = within(screen.getByRole('listbox')).getByRole('option', {
      name: 'Plastik karta',
    });

    fireEvent.mouseDown(cardOption);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.mouseUp(cardOption);
    fireEvent.click(cardOption);

    expect(handleValueChange).toHaveBeenCalledOnce();
    expect(handleValueChange).toHaveBeenCalledWith('card');
  });

  it('accepts pointer input and keyboard selection in the portal search field', async () => {
    const handleValueChange = vi.fn();
    render(
      <Select
        label="To‘lov usuli"
        searchable
        options={options}
        value="all"
        onValueChange={handleValueChange}
      />,
    );
    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    const search = screen.getByRole('textbox', { name: 'To‘lov usuli bo‘yicha qidirish' });
    await waitFor(() => expect(search).toHaveFocus());

    fireEvent.mouseDown(search);
    fireEvent.mouseUp(search);
    fireEvent.click(search);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'a' } });
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(handleValueChange).toHaveBeenCalledWith('cash');
    expect(trigger).toHaveFocus();
  });

  it('keeps Space available for search text and closes on an outside pointer', () => {
    const handleValueChange = vi.fn();
    render(<Select searchable options={options} value="all" onValueChange={handleValueChange} />);
    fireEvent.click(screen.getByRole('combobox'));
    const search = screen.getByRole('textbox', { name: 'Variantlarni qidirish' });

    expect(fireEvent.keyDown(search, { key: ' ' })).toBe(true);
    expect(handleValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('closes when pressing Escape key', async () => {
    render(<Select options={options} value="all" />);
    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
  });

  it('renders label, hint, and error properly', () => {
    render(
      <Select
        label="To'lov turi"
        hint="Iltimos birini tanlang"
        error="Maydon to'ldirilishi shart"
        options={options}
      />
    );
    expect(screen.getByText("To'lov turi")).toBeInTheDocument();
    expect(screen.getByText("Maydon to'ldirilishi shart")).toBeInTheDocument();
  });
});
