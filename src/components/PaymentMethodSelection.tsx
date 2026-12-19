import React, { useMemo, useState } from 'react';

export interface PaymentMethod {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  available?: boolean;
  fee?: number;
}

export interface PaymentMethodSelectionProps {
  methods: PaymentMethod[];
  selectedMethodId?: string;
  defaultMethodId?: string;
  onSelect?: (method: PaymentMethod) => void;
  onValidationChange?: (isValid: boolean, error?: string) => void;
  disabled?: boolean;
  className?: string;
}

export function validatePaymentMethodSelection(
  methods: PaymentMethod[],
  selectedMethodId?: string
): { isValid: boolean; error?: string } {
  if (!methods || methods.length === 0) {
    return { isValid: false, error: 'No payment methods available' };
  }

  if (!selectedMethodId) {
    return { isValid: false, error: 'Please select a payment method' };
  }

  const selected = methods.find((method) => method.id === selectedMethodId);

  if (!selected) {
    return { isValid: false, error: 'Selected payment method is not available' };
  }

  if (selected.available === false) {
    return { isValid: false, error: `${selected.name} is currently unavailable` };
  }

  return { isValid: true };
}

export function resolveDefaultPaymentMethod(
  methods: PaymentMethod[],
  defaultMethodId?: string
): string | undefined {
  if (!methods || methods.length === 0) {
    return undefined;
  }

  if (defaultMethodId) {
    const defaultMethod = methods.find(
      (method) => method.id === defaultMethodId && method.available !== false
    );
    if (defaultMethod) {
      return defaultMethod.id;
    }
  }

  const firstAvailable = methods.find((method) => method.available !== false);
  return firstAvailable?.id;
}

export const PaymentMethodSelection: React.FC<PaymentMethodSelectionProps> = ({
  methods,
  selectedMethodId,
  defaultMethodId,
  onSelect,
  onValidationChange,
  disabled = false,
  className = '',
}) => {
  const initialSelection = useMemo(
    () => selectedMethodId ?? resolveDefaultPaymentMethod(methods, defaultMethodId),
    [selectedMethodId, methods, defaultMethodId]
  );

  const [internalSelectedId, setInternalSelectedId] = useState<string | undefined>(
    initialSelection
  );

  const activeSelectedId = selectedMethodId ?? internalSelectedId;

  const validation = useMemo(
    () => validatePaymentMethodSelection(methods, activeSelectedId),
    [methods, activeSelectedId]
  );

  React.useEffect(() => {
    onValidationChange?.(validation.isValid, validation.error);
  }, [validation.isValid, validation.error, onValidationChange]);

  const handleSelect = (method: PaymentMethod) => {
    if (disabled || method.available === false) {
      return;
    }

    setInternalSelectedId(method.id);
    onSelect?.(method);
  };

  if (!methods || methods.length === 0) {
    return (
      <div className={`payment-method-selection ${className}`.trim()}>
        <p className="payment-method-selection__empty">
          No payment methods available.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`payment-method-selection ${className}`.trim()}
      role="radiogroup"
      aria-label="Payment method selection"
    >
      <h3 className="payment-method-selection__title">Select Payment Method</h3>

      <ul className="payment-method-selection__list">
        {methods.map((method) => {
          const isSelected = activeSelectedId === method.id;
          const isUnavailable = method.available === false;

          return (
            <li
              key={method.id}
              className={`payment-method-selection__item${
                isSelected ? ' payment-method-selection__item--selected' : ''
              }${isUnavailable ? ' payment-method-selection__item--unavailable' : ''}`}
            >
              <label className="payment-method-selection__label">
                <input
                  type="radio"
                  name="payment-method"
                  value={method.id}
                  checked={isSelected}
                  disabled={disabled || isUnavailable}
                  onChange={() => handleSelect(method)}
                  aria-checked={isSelected}
                />

                {method.icon && (
                  <span
                    className="payment-method-selection__icon"
                    aria-hidden="true"
                  >
                    {method.icon}
                  </span>
                )}

                <span className="payment-method-selection__details">
                  <span className="payment-method-selection__name">
                    {method.name}
                  </span>

                  {method.description && (
                    <span className="payment-method-selection__description">
                      {method.description}
                    </span>
                  )}

                  {typeof method.fee === 'number' && method.fee > 0 && (
                    <span className="payment-method-selection__fee">
                      Fee: {method.fee}
                    </span>
                  )}

                  {isUnavailable && (
                    <span className="payment-method-selection__unavailable">
                      Unavailable
                    </span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {!validation.isValid && validation.error && (
        <p
          className="payment-method-selection__error"
          role="alert"
        >
          {validation.error}
        </p>
      )}
    </div>
  );
};

export default PaymentMethodSelection;
