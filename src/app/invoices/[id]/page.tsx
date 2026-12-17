'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useInvoices } from '@/hooks/useInvoices';
import type { Invoice } from '@/types/invoice';

export default function InvoiceDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';
  const { invoices, updateInvoice } = useInvoices();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Partial<Invoice>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const found = invoices.find((inv) => inv.id === id) ?? null;
    setInvoice(found);
    if (found) setDraft(found);
  }, [id, invoices]);

  if (!invoice) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p className="text-gray-600">Invoice not found.</p>
        <button
          type="button"
          onClick={() => router.push('/invoices')}
          className="mt-4 rounded border px-4 py-2"
        >
          Back to invoices
        </button>
      </main>
    );
  }

  const handleChange = (field: keyof Invoice, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = () => {
    const updated = { ...invoice, ...draft } as Invoice;
    updateInvoice?.(updated);
    setInvoice(updated);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setDraft(invoice);
    setIsEditing(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(invoice, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleShare = async () => {
    const shareData = {
      title: `Invoice ${invoice.id}`,
      text: `Invoice ${invoice.id} - ${invoice.status}`,
      url: typeof window !== 'undefined' ? window.location.href : '',
    };
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share(shareData);
      } catch {
        // user cancelled
      }
    } else {
      await handleCopy();
    }
  };

  const handlePay = () => {
    const updated = { ...invoice, status: 'paid' } as Invoice;
    updateInvoice?.(updated);
    setInvoice(updated);
    setDraft(updated);
  };

  const handleVerify = () => {
    const updated = { ...invoice, status: 'verified' } as Invoice;
    updateInvoice?.(updated);
    setInvoice(updated);
    setDraft(updated);
  };

  const statusColor =
    invoice.status === 'paid'
      ? 'bg-green-100 text-green-800'
      : invoice.status === 'pending'
      ? 'bg-yellow-100 text-yellow-800'
      : invoice.status === 'overdue'
      ? 'bg-red-100 text-red-800'
      : 'bg-gray-100 text-gray-800';

  return (
    <main className="mx-auto max-w-3xl p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Invoice {invoice.id}</h1>
          <span
            className={`mt-2 inline-block rounded-full px-3 py-1 text-sm font-medium ${statusColor}`}
            data-testid="invoice-status"
          >
            {invoice.status}
          </span>
        </div>
        <button
          type="button"
          onClick={() => router.push('/invoices')}
          className="rounded border px-4 py-2"
        >
          Back
        </button>
      </div>

      <section className="space-y-4 rounded border p-4">
        {isEditing ? (
          <div className="space-y-3">
            <label className="block">
              <span className="text-sm text-gray-600">Client</span>
              <input
                type="text"
                value={draft.client ?? ''}
                onChange={(e) => handleChange('client', e.target.value)}
                className="mt-1 w-full rounded border px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm text-gray-600">Amount</span>
              <input
                type="text"
                value={draft.amount ?? ''}
                onChange={(e) => handleChange('amount', e.target.value)}
                className="mt-1 w-full rounded border px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm text-gray-600">Description</span>
              <textarea
                value={draft.description ?? ''}
                onChange={(e) => handleChange('description', e.target.value)}
                className="mt-1 w-full rounded border px-3 py-2"
              />
            </label>
            <label className="block">
              <span className="text-sm text-gray-600">Due date</span>
              <input
                type="text"
                value={draft.dueDate ?? ''}
                onChange={(e) => handleChange('dueDate', e.target.value)}
                className="mt-1 w-full rounded border px-3 py-2"
              />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="rounded bg-blue-600 px-4 py-2 text-white"
              >
                Save
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="rounded border px-4 py-2"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-gray-600">Client</dt>
              <dd className="font-medium">{invoice.client}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-600">Amount</dt>
              <dd className="font-medium">{invoice.amount}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-600">Description</dt>
              <dd className="font-medium">{invoice.description}</dd>
            </div>
            <div>
              <dt className="text-sm text-gray-600">Due date</dt>
              <dd className="font-medium">{invoice.dueDate}</dd>
            </div>
          </dl>
        )}
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        {!isEditing && (
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="rounded border px-4 py-2"
          >
            Edit
          </button>
        )}
        <button
          type="button"
          onClick={handlePay}
          className="rounded bg-green-600 px-4 py-2 text-white"
        >
          Pay
        </button>
        <button
          type="button"
          onClick={handleVerify}
          className="rounded bg-indigo-600 px-4 py-2 text-white"
        >
          Verify
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="rounded border px-4 py-2"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="rounded border px-4 py-2"
        >
          Share
        </button>
      </div>
    </main>
  );
}
