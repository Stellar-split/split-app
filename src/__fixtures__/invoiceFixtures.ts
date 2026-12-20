import type { Invoice, InvoiceItem } from '@/types/invoice';

/** Factory for a line item; override any field. */
export function makeInvoiceItem(overrides: Partial<InvoiceItem> = {}): InvoiceItem {
  return { id: 'item-1', description: 'Consulting', quantity: 2, unitPrice: 50, amount: 100, ...overrides };
}

/** Factory for an Invoice (app type in src/types/invoice.ts); override any field. */
export function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  const items = overrides.items ?? [makeInvoiceItem()];
  const subtotal = items.reduce((s, i) => s + i.amount, 0);
  return {
    id: 'inv-1',
    invoiceNumber: 'INV-0001',
    customerName: 'Ada Customer',
    customerEmail: 'ada@example.com',
    issueDate: '2025-01-01',
    dueDate: '2025-01-31',
    currency: 'USD',
    items,
    subtotal,
    taxRate: 0,
    taxAmount: 0,
    total: subtotal,
    status: 'draft' as Invoice['status'],
    ...overrides,
  };
}

/** Static fixture list. */
export const invoiceFixtures: Invoice[] = [
  makeInvoice(),
  makeInvoice({ id: 'inv-2', invoiceNumber: 'INV-0002', customerName: 'Bola Buyer' }),
];
