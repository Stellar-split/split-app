import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import InvoiceAnalyticsDashboard from '../components/InvoiceAnalyticsDashboard';

const invoices = [
  { id: '1', amount: 1000, status: 'paid', issuedAt: '2024-01-10', paidAt: '2024-01-15' },
  { id: '2', amount: 500, status: 'paid', issuedAt: '2024-02-05', paidAt: '2024-02-20' },
  { id: '3', amount: 750, status: 'pending', issuedAt: '2024-02-10' },
  { id: '4', amount: 250, status: 'overdue', issuedAt: '2024-01-20' },
];

describe('InvoiceAnalyticsDashboard', () => {
  it('renders the analytics dashboard', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByTestId('invoice-analytics-dashboard')).toBeInTheDocument();
  });

  it('displays total invoice amount', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByTestId('metric-total-amount')).toHaveTextContent('2500');
  });

  it('displays paid invoice amount', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByTestId('metric-paid-amount')).toHaveTextContent('1500');
  });

  it('displays outstanding invoice amount', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByTestId('metric-outstanding-amount')).toHaveTextContent('1000');
  });

  it('displays invoice counts by status', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByTestId('metric-paid-count')).toHaveTextContent('2');
    expect(screen.getByTestId('metric-pending-count')).toHaveTextContent('1');
    expect(screen.getByTestId('metric-overdue-count')).toHaveTextContent('1');
  });

  it('renders chart widgets', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByTestId('chart-status-breakdown')).toBeInTheDocument();
    expect(screen.getByTestId('chart-monthly-revenue')).toBeInTheDocument();
  });

  it('offers export options', () => {
    render(<InvoiceAnalyticsDashboard invoices={invoices} />);
    expect(screen.getByRole('button', { name: /export csv/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /export json/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
  });
});
