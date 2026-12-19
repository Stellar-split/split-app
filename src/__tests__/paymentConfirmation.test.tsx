import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import PaymentConfirmation from '../components/PaymentConfirmation';

describe('PaymentConfirmation', () => {
  const defaultProps = {
    amount: 100,
    fee: 2.5,
    currency: 'USD',
    onConfirm: jest.fn(),
    onCancel: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the payment preview heading', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    expect(screen.getByText(/payment preview/i)).toBeInTheDocument();
  });

  it('displays the payment amount accurately', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    expect(screen.getByText('$100.00')).toBeInTheDocument();
  });

  it('displays the fee accurately', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    expect(screen.getByText('$2.50')).toBeInTheDocument();
  });

  it('displays the total including fees', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    expect(screen.getByText('$102.50')).toBeInTheDocument();
  });

  it('renders a clear confirmation action', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    expect(screen.getByRole('button', { name: /confirm payment/i })).toBeInTheDocument();
  });

  it('calls onConfirm when the confirmation action is clicked', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /confirm payment/i }));
    expect(defaultProps.onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when the cancel action is clicked', () => {
    render(<PaymentConfirmation {...defaultProps} />);
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    expect(defaultProps.onCancel).toHaveBeenCalledTimes(1);
  });
});
