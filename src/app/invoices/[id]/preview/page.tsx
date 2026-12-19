'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import type { Invoice } from '@/types/invoice';

export default function InvoicePreviewPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/invoices/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load invoice');
        return res.json();
      })
      .then((data: Invoice) => {
        if (!cancelled) setInvoice(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const generatePdf = async (): Promise<Blob> => {
    const res = await fetch(`/api/invoices/${id}/pdf`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to generate PDF');
    return res.blob();
  };

  const handleDownload = async () => {
    if (!invoice) return;
    setGenerating(true);
    setError(null);
    try {
      const blob = await generatePdf();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `invoice-${invoice.number ?? id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download PDF');
    } finally {
      setGenerating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return <div className="p-6">Loading invoice preview…</div>;
  }

  if (error && !invoice) {
    return <div className="p-6 text-red-600">{error}</div>;
  }

  if (!invoice) {
    return <div className="p-6">Invoice not found.</div>;
  }

  return (
    <div className="p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={handleDownload}
          disabled={generating}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          {generating ? 'Generating…' : 'Download PDF'}
        </button>
        <button
          type="button"
          onClick={handlePrint}
          className="rounded border px-4 py-2"
        >
          Print
        </button>
      </div>

      {error && <div className="mb-4 text-red-600 print:hidden">{error}</div>}

      <div className="invoice-preview rounded border p-6">
        <header className="mb-6 flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">Invoice</h1>
            {invoice.number && <p className="text-gray-600">#{invoice.number}</p>}
          </div>
          <div className="text-right text-sm text-gray-600">
            {invoice.issueDate && <p>Issued: {invoice.issueDate}</p>}
            {invoice.dueDate && <p>Due: {invoice.dueDate}</p>}
          </div>
        </header>

        {invoice.clientName && (
          <section className="mb-6">
            <h2 className="mb-1 text-sm font-semibold uppercase text-gray-500">Bill To</h2>
            <p>{invoice.clientName}</p>
            {invoice.clientEmail && <p className="text-gray-600">{invoice.clientEmail}</p>}
          </section>
        )}

        <table className="mb-6 w-full text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="py-2">Description</th>
              <th className="py-2 text-right">Qty</th>
              <th className="py-2 text-right">Unit Price</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(invoice.items ?? []).map((item, index) => (
              <tr key={item.id ?? index} className="border-b">
                <td className="py-2">{item.description}</td>
                <td className="py-2 text-right">{item.quantity}</td>
                <td className="py-2 text-right">{item.unitPrice}</td>
                <td className="py-2 text-right">
                  {(item.quantity * item.unitPrice).toFixed(2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-64 text-sm">
            <div className="flex justify-between border-t pt-2 font-semibold">
              <span>Total</span>
              <span>{invoice.total != null ? invoice.total.toFixed(2) : '0.00'}</span>
            </div>
          </div>
        </div>

        {invoice.notes && (
          <section className="mt-6 text-sm text-gray-600">
            <h2 className="mb-1 font-semibold uppercase text-gray-500">Notes</h2>
            <p>{invoice.notes}</p>
          </section>
        )}
      </div>
    </div>
  );
}
