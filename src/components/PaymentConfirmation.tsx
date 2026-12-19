import React, { useState } from 'react';

export interface PaymentConfirmationProps {
  amount: number;
  fee?: number;
  currency?: string;
  recipient?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
}

const formatCurrency = (value: number, currency: string): string => {
  const safeValue = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).format(safeValue);
  } catch {
    return `${safeValue.toFixed(2)} ${currency}`;
  }
};

export const PaymentConfirmation: React.FC<PaymentConfirmationProps> = ({
  amount,
  fee = 0,
  currency = 'USD',
  recipient,
  onConfirm,
  onCancel,
}) => {
  const [confirmed, setConfirmed] = useState(false);

  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const safeFee = Number.isFinite(fee) ? fee : 0;
  const total = safeAmount + safeFee;

  const handleConfirm = () => {
    setConfirmed(true);
    onConfirm?.();
  };

  return (
    <div className="payment-confirmation" role="region" aria-label="Payment confirmation">
      <h2>Confirm Payment</h2>

      <div className="payment-preview">
        <h3>Payment Preview</h3>
        {recipient && (
          <div className="payment-row">
            <span>Recipient</span>
            <span>{recipient}</span>
          </div>
        )}
        <div className="payment-row">
          <span>Amount</span>
          <span data-testid="payment-amount">{formatCurrency(safeAmount, currency)}</span>
        </div>
        <div className="payment-row">
          <span>Fee</span>
          <span data-testid="payment-fee">{formatCurrency(safeFee, currency)}</span>
        </div>
        <div className="payment-row payment-total">
          <span>Total</span>
          <span data-testid="payment-total">{formatCurrency(total, currency)}</span>
        </div>
      </div>

      {confirmed ? (
        <div className="payment-confirmed" role="status">
          Payment confirmed.
        </div>
      ) : (
        <div className="payment-actions">
          {onCancel && (
            <button type="button" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button type="button" onClick={handleConfirm}>
            Confirm Payment
          </button>
        </div>
      )}
    </div>
  );
};

export default PaymentConfirmation;
