export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerEmail?: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  notes?: string;
  items: InvoiceItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  status: InvoiceStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';

export interface InvoiceFormValues {
  invoiceNumber: string;
  customerName: string;
  customerEmail?: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  notes?: string;
  items: InvoiceItem[];
  taxRate: number;
  status: InvoiceStatus;
}

export interface InvoiceValidationErrors {
  invoiceNumber?: string;
  customerName?: string;
  customerEmail?: string;
  issueDate?: string;
  dueDate?: string;
  currency?: string;
  items?: string;
  taxRate?: string;
  status?: string;
}

export interface InvoiceEditState {
  isEditing: boolean;
  draft: InvoiceFormValues | null;
  errors: InvoiceValidationErrors;
  isSaving: boolean;
}

export interface InvoiceEditHandlers {
  onEdit: (invoice: Invoice) => void;
  onChange: (field: keyof InvoiceFormValues, value: unknown) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function toInvoiceFormValues(invoice: Invoice): InvoiceFormValues {
  return {
    invoiceNumber: invoice.invoiceNumber,
    customerName: invoice.customerName,
    customerEmail: invoice.customerEmail,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    currency: invoice.currency,
    notes: invoice.notes,
    items: invoice.items.map((item) => ({ ...item })),
    taxRate: invoice.taxRate,
    status: invoice.status,
  };
}

export function validateInvoiceForm(values: InvoiceFormValues): InvoiceValidationErrors {
  const errors: InvoiceValidationErrors = {};

  if (!values.invoiceNumber || !values.invoiceNumber.trim()) {
    errors.invoiceNumber = 'Invoice number is required';
  }

  if (!values.customerName || !values.customerName.trim()) {
    errors.customerName = 'Customer name is required';
  }

  if (values.customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.customerEmail)) {
    errors.customerEmail = 'Customer email is invalid';
  }

  if (!values.issueDate) {
    errors.issueDate = 'Issue date is required';
  }

  if (!values.dueDate) {
    errors.dueDate = 'Due date is required';
  } else if (values.issueDate && values.dueDate < values.issueDate) {
    errors.dueDate = 'Due date must be on or after issue date';
  }

  if (!values.currency || !values.currency.trim()) {
    errors.currency = 'Currency is required';
  }

  if (!values.items || values.items.length === 0) {
    errors.items = 'At least one invoice item is required';
  } else {
    const invalidItem = values.items.some(
      (item) =>
        !item.description ||
        !item.description.trim() ||
        !Number.isFinite(item.quantity) ||
        item.quantity <= 0 ||
        !Number.isFinite(item.unitPrice) ||
        item.unitPrice < 0
    );
    if (invalidItem) {
      errors.items = 'Each item requires a description, positive quantity, and non-negative unit price';
    }
  }

  if (!Number.isFinite(values.taxRate) || values.taxRate < 0 || values.taxRate > 100) {
    errors.taxRate = 'Tax rate must be between 0 and 100';
  }

  if (!values.status) {
    errors.status = 'Status is required';
  }

  return errors;
}

export function hasInvoiceValidationErrors(errors: InvoiceValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function applyInvoiceFormValues(invoice: Invoice, values: InvoiceFormValues): Invoice {
  const items = values.items.map((item) => ({
    ...item,
    amount: item.quantity * item.unitPrice,
  }));
  const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
  const taxAmount = subtotal * (values.taxRate / 100);
  const total = subtotal + taxAmount;

  return {
    ...invoice,
    invoiceNumber: values.invoiceNumber.trim(),
    customerName: values.customerName.trim(),
    customerEmail: values.customerEmail?.trim() || undefined,
    issueDate: values.issueDate,
    dueDate: values.dueDate,
    currency: values.currency.trim(),
    notes: values.notes,
    items,
    subtotal,
    taxRate: values.taxRate,
    taxAmount,
    total,
    status: values.status,
    updatedAt: new Date().toISOString(),
  };
}
