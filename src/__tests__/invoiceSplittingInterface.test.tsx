import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import InvoiceSplittingInterface from '@/components/InvoiceSplittingInterface';

describe('InvoiceSplittingInterface', () => {
  const defaultRecipients = [
    { id: '1', name: 'Alice', percentage: 60 },
    { id: '2', name: 'Bob', percentage: 40 },
  ];

  it('renders the split visualization with recipient names and percentages', () => {
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={defaultRecipients}
        onChange={jest.fn()}
      />
    );

    expect(screen.getByTestId('split-visualization')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
  });

  it('displays the distributed amount for each recipient', () => {
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={defaultRecipients}
        onChange={jest.fn()}
      />
    );

    expect(screen.getByText('$600.00')).toBeInTheDocument();
    expect(screen.getByText('$400.00')).toBeInTheDocument();
  });

  it('updates a recipient percentage via the percentage input', () => {
    const onChange = jest.fn();
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={defaultRecipients}
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText('Percentage for Alice');
    fireEvent.change(input, { target: { value: '70' } });

    expect(onChange).toHaveBeenCalledWith([
      { id: '1', name: 'Alice', percentage: 70 },
      { id: '2', name: 'Bob', percentage: 40 },
    ]);
  });

  it('adds a new recipient', () => {
    const onChange = jest.fn();
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={defaultRecipients}
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /add recipient/i }));

    expect(onChange).toHaveBeenCalled();
    const updated = onChange.mock.calls[0][0];
    expect(updated).toHaveLength(3);
  });

  it('removes a recipient', () => {
    const onChange = jest.fn();
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={defaultRecipients}
        onChange={onChange}
      />
    );

    const row = screen.getByTestId('recipient-row-2');
    fireEvent.click(within(row).getByRole('button', { name: /remove/i }));

    expect(onChange).toHaveBeenCalledWith([
      { id: '1', name: 'Alice', percentage: 60 },
    ]);
  });

  it('edits a recipient name', () => {
    const onChange = jest.fn();
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={defaultRecipients}
        onChange={onChange}
      />
    );

    const nameInput = screen.getByLabelText('Name for Alice');
    fireEvent.change(nameInput, { target: { value: 'Alicia' } });

    expect(onChange).toHaveBeenCalledWith([
      { id: '1', name: 'Alicia', percentage: 60 },
      { id: '2', name: 'Bob', percentage: 40 },
    ]);
  });

  it('shows a validation error when percentages do not total 100', () => {
    render(
      <InvoiceSplittingInterface
        totalAmount={1000}
        recipients={[
          { id: '1', name: 'Alice', percentage: 50 },
          { id: '2', name: 'Bob', percentage: 30 },
        ]}
        onChange={jest.fn()}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/must total 100%/i);
  });
});
