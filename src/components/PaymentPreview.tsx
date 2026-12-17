import React, { useState } from 'react';

export interface PaymentPreviewProps {
  amount: number;
  fee?: number;
  currency?: string;
  onConfirm?: () => void;
  onCancel?: () => void;
  isSubmitting?: boolean;
}

const formatCurrency = (value: number, currency: string): string => {
  const safeValue = Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safeValue);
  } catch {
    return `${currency} ${safeValue.toFixed(2)}`;
  }
};

export const PaymentPreview: React.FC<PaymentPreviewProps> = ({
  amount,
  fee = 0,
  currency = 'USD',
  onConfirm,
  onCancel,
  isSubmitting = false,
}) => {
  const [confirmed, setConfirmed] = useState(false);

  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const safeFee = Number.isFinite(fee) ? fee : 0;
  const total = safeAmount + safeFee;

  const handleConfirm = () => {
    if (isSubmitting || confirmed) {
      return;
    }
    setConfirmed(true);
    onConfirm?.();
  };

  return (
    <div className="payment-preview" data-testid="payment-preview">
      <h2 className="payment-preview__title">Payment Preview</h2>

      <dl className="payment-preview__details">
        <div className="payment-preview__row">
          <dt>Amount</dt>
          <dd data-testid="payment-amount">{formatCurrency(safeAmount, currency)}</dd>
        </div>
        <div className="payment-preview__row">
          <dt>Fee</dt>
          <dd data-testid="payment-fee">{formatCurrency(safeFee, currency)}</dd>
        </div>
        <div className="payment-preview__row payment-preview__row--total">
          <dt>Total</dt>
          <dd data-testid="payment-total">{formatCurrency(total, currency)}</dd>
        </div>
      </dl>

      <div className="payment-preview__actions">
        {onCancel && (
          <button
            type="button"
            className="payment-preview__cancel"
            onClick={onCancel}
            disabled={isSubmitting || confirmed}
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          className="payment-preview__confirm"
          onClick={handleConfirm}
          disabled={isSubmitting || confirmed}
          data-testid="payment-confirm-button"
        >
          {confirmed ? 'Confirmed' : isSubmitting ? 'Processing...' : 'Confirm Payment'}
        </button>
      </div>

      {confirmed && (
        <p className="payment-preview__status" role="status" data-testid="payment-confirmed">
          Payment confirmed.
        </p>
      )}
    </div>
  );
};

export default PaymentPreview;
