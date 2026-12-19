export interface PaymentMethod {
  id: string;
  name: string;
  description?: string;
  available: boolean;
  fee?: number;
  isDefault?: boolean;
}

export interface PaymentMethodSelection {
  selectedMethodId: string | null;
  availableMethods: PaymentMethod[];
  defaultMethodId: string | null;
}

export interface PaymentMethodValidationResult {
  isValid: boolean;
  errors: string[];
}

export function getAvailablePaymentMethods(methods: PaymentMethod[]): PaymentMethod[] {
  return methods.filter((method) => method.available);
}

export function getDefaultPaymentMethod(methods: PaymentMethod[]): PaymentMethod | null {
  const available = getAvailablePaymentMethods(methods);
  if (available.length === 0) {
    return null;
  }
  const explicitDefault = available.find((method) => method.isDefault);
  return explicitDefault ?? available[0];
}

export function createPaymentMethodSelection(methods: PaymentMethod[]): PaymentMethodSelection {
  const availableMethods = getAvailablePaymentMethods(methods);
  const defaultMethod = getDefaultPaymentMethod(availableMethods);
  return {
    selectedMethodId: defaultMethod ? defaultMethod.id : null,
    availableMethods,
    defaultMethodId: defaultMethod ? defaultMethod.id : null,
  };
}

export function selectPaymentMethod(
  selection: PaymentMethodSelection,
  methodId: string | null
): PaymentMethodSelection {
  return {
    ...selection,
    selectedMethodId: methodId,
  };
}

export function validatePaymentMethodSelection(
  selection: PaymentMethodSelection
): PaymentMethodValidationResult {
  const errors: string[] = [];

  if (selection.availableMethods.length === 0) {
    errors.push('No payment methods are available.');
  }

  if (!selection.selectedMethodId) {
    errors.push('Please select a payment method.');
  } else {
    const selected = selection.availableMethods.find(
      (method) => method.id === selection.selectedMethodId
    );
    if (!selected) {
      errors.push('Selected payment method is not available.');
    } else if (!selected.available) {
      errors.push('Selected payment method is currently unavailable.');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

export function getSelectedPaymentMethod(
  selection: PaymentMethodSelection
): PaymentMethod | null {
  if (!selection.selectedMethodId) {
    return null;
  }
  return (
    selection.availableMethods.find(
      (method) => method.id === selection.selectedMethodId
    ) ?? null
  );
}
