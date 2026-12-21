import React, { useState } from 'react';
import RichTextEditor from './RichTextEditor';

export interface Invoice {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientEmail: string;
  amount: number;
  dueDate: string;
  description: string;
  status: 'draft' | 'sent' | 'paid' | 'overdue';
}

export interface InvoiceEditorProps {
  invoice: Invoice;
  onSave: (invoice: Invoice) => void;
  onCancel: () => void;
}

export interface InvoiceFormErrors {
  invoiceNumber?: string;
  clientName?: string;
  clientEmail?: string;
  amount?: string;
  dueDate?: string;
}

export function validateInvoice(invoice: Invoice): InvoiceFormErrors {
  const errors: InvoiceFormErrors = {};

  if (!invoice.invoiceNumber || !invoice.invoiceNumber.trim()) {
    errors.invoiceNumber = 'Invoice number is required';
  }

  if (!invoice.clientName || !invoice.clientName.trim()) {
    errors.clientName = 'Client name is required';
  }

  if (!invoice.clientEmail || !invoice.clientEmail.trim()) {
    errors.clientEmail = 'Client email is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(invoice.clientEmail.trim())) {
    errors.clientEmail = 'Client email is invalid';
  }

  if (invoice.amount === null || invoice.amount === undefined || Number.isNaN(invoice.amount)) {
    errors.amount = 'Amount is required';
  } else if (invoice.amount <= 0) {
    errors.amount = 'Amount must be greater than zero';
  }

  if (!invoice.dueDate || !invoice.dueDate.trim()) {
    errors.dueDate = 'Due date is required';
  } else if (Number.isNaN(Date.parse(invoice.dueDate))) {
    errors.dueDate = 'Due date is invalid';
  }

  return errors;
}

const InvoiceEditor: React.FC<InvoiceEditorProps> = ({ invoice, onSave, onCancel }) => {
  const [form, setForm] = useState<Invoice>({ ...invoice });
  const [errors, setErrors] = useState<InvoiceFormErrors>({});

  const handleChange = (
    field: keyof Invoice,
    value: string | number
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const validationErrors = validateInvoice(form);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }
    onSave({ ...form });
  };

  return (
    <form className="invoice-editor" onSubmit={handleSubmit} noValidate>
      <h2>Edit Invoice</h2>

      <div className="invoice-editor__field">
        <label htmlFor="invoiceNumber">Invoice Number</label>
        <input
          id="invoiceNumber"
          name="invoiceNumber"
          type="text"
          value={form.invoiceNumber}
          onChange={(e) => handleChange('invoiceNumber', e.target.value)}
        />
        {errors.invoiceNumber && (
          <span className="invoice-editor__error" role="alert">
            {errors.invoiceNumber}
          </span>
        )}
      </div>

      <div className="invoice-editor__field">
        <label htmlFor="clientName">Client Name</label>
        <input
          id="clientName"
          name="clientName"
          type="text"
          value={form.clientName}
          onChange={(e) => handleChange('clientName', e.target.value)}
        />
        {errors.clientName && (
          <span className="invoice-editor__error" role="alert">
            {errors.clientName}
          </span>
        )}
      </div>

      <div className="invoice-editor__field">
        <label htmlFor="clientEmail">Client Email</label>
        <input
          id="clientEmail"
          name="clientEmail"
          type="email"
          value={form.clientEmail}
          onChange={(e) => handleChange('clientEmail', e.target.value)}
        />
        {errors.clientEmail && (
          <span className="invoice-editor__error" role="alert">
            {errors.clientEmail}
          </span>
        )}
      </div>

      <div className="invoice-editor__field">
        <label htmlFor="amount">Amount</label>
        <input
          id="amount"
          name="amount"
          type="number"
          step="0.01"
          value={Number.isNaN(form.amount) ? '' : form.amount}
          onChange={(e) => handleChange('amount', parseFloat(e.target.value))}
        />
        {errors.amount && (
          <span className="invoice-editor__error" role="alert">
            {errors.amount}
          </span>
        )}
      </div>

      <div className="invoice-editor__field">
        <label htmlFor="dueDate">Due Date</label>
        <input
          id="dueDate"
          name="dueDate"
          type="date"
          value={form.dueDate}
          onChange={(e) => handleChange('dueDate', e.target.value)}
        />
        {errors.dueDate && (
          <span className="invoice-editor__error" role="alert">
            {errors.dueDate}
          </span>
        )}
      </div>

      <div className="invoice-editor__field">
        <label htmlFor="description">Description</label>
        <RichTextEditor
          id="description"
          name="description"
          value={form.description}
          onChange={(value) => handleChange('description', value)}
        />
      </div>

      <div className="invoice-editor__field">
        <label htmlFor="status">Status</label>
        <select
          id="status"
          name="status"
          value={form.status}
          onChange={(e) => handleChange('status', e.target.value)}
        >
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
        </select>
      </div>

      <div className="invoice-editor__actions">
        <button type="submit">Save</button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
};

export default InvoiceEditor;
