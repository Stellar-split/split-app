import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  TransactionHistory,
  filterTransactions,
  sortTransactions,
  Transaction,
} from '../components/TransactionHistory';

const transactions: Transaction[] = [
  {
    id: 'tx-1',
    type: 'send',
    amount: 10,
    asset: 'ETH',
    status: 'completed',
    timestamp: '2024-01-01T10:00:00Z',
    counterparty: '0xabc',
    fee: 0.01,
  },
  {
    id: 'tx-2',
    type: 'receive',
    amount: 50,
    asset: 'ETH',
    status: 'completed',
    timestamp: '2024-01-03T10:00:00Z',
  },
  {
    id: 'tx-3',
    type: 'payment',
    amount: 25,
    asset: 'USDC',
    status: 'pending',
    timestamp: '2024-01-02T10:00:00Z',
  },
];

describe('TransactionHistory', () => {
  it('displays transactions', () => {
    render(<TransactionHistory transactions={transactions} />);
    expect(screen.getByText('tx-1')).toBeInTheDocument();
    expect(screen.getByText('tx-2')).toBeInTheDocument();
    expect(screen.getByText('tx-3')).toBeInTheDocument();
  });

  it('filters transactions by type', () => {
    render(<TransactionHistory transactions={transactions} />);
    fireEvent.change(screen.getByLabelText('Filter transactions'), {
      target: { value: 'payment' },
    });
    expect(screen.getByText('tx-3')).toBeInTheDocument();
    expect(screen.queryByText('tx-1')).not.toBeInTheDocument();
  });

  it('sorts transactions by date descending by default', () => {
    render(<TransactionHistory transactions={transactions} />);
    const items = screen.getAllByRole('button');
    expect(items[0]).toHaveTextContent('tx-2');
    expect(items[1]).toHaveTextContent('tx-3');
    expect(items[2]).toHaveTextContent('tx-1');
  });

  it('sorts transactions by amount', () => {
    render(<TransactionHistory transactions={transactions} />);
    fireEvent.change(screen.getByLabelText('Sort transactions'), {
      target: { value: 'amount-desc' },
    });
    const items = screen.getAllByRole('button');
    expect(items[0]).toHaveTextContent('tx-2');
    expect(items[1]).toHaveTextContent('tx-3');
    expect(items[2]).toHaveTextContent('tx-1');
  });

  it('shows transaction detail view on selection', () => {
    render(<TransactionHistory transactions={transactions} />);
    fireEvent.click(screen.getByText('tx-1'));
    expect(screen.getByRole('region', { name: 'Transaction details' })).toBeInTheDocument();
    expect(screen.getByText('0xabc')).toBeInTheDocument();
  });

  it('filters and sorts via helper functions', () => {
    expect(filterTransactions(transactions, 'send')).toHaveLength(1);
    expect(sortTransactions(transactions, 'amount-asc')[0].id).toBe('tx-1');
  });
});
