import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Invoice } from '../types/invoice';
import OptimizedImage from './OptimizedImage';

interface InvoicePreviewProps {
  invoice: Invoice;
  onClose?: () => void;
}

const currency = (value: number): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
    Number.isFinite(value) ? value : 0
  );

const formatDate = (value?: string): string => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
};

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const InvoicePreview: React.FC<InvoicePreviewProps> = ({ invoice, onClose }) => {
  const previewRef = useRef<HTMLDivElement>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const items = invoice.items ?? [];
  const logoUrl = (invoice as Invoice & { logoUrl?: string }).logoUrl;

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + (item.quantity ?? 0) * (item.unitPrice ?? 0), 0),
    [items]
  );
  const tax = useMemo(() => subtotal * ((invoice.taxRate ?? 0) / 100), [subtotal, invoice.taxRate]);
  const total = subtotal + tax;

  const buildHtml = useCallback((): string => {
    const rows = items
      .map(
        (item) => `
          <tr>
            <td>${escapeHtml(item.description ?? '')}</td>
            <td class="num">${item.quantity ?? 0}</td>
            <td class="num">${currency(item.unitPrice ?? 0)}</td>
            <td class="num">${currency((item.quantity ?? 0) * (item.unitPrice ?? 0))}</td>
          </tr>`
      )
      .join('');

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Invoice ${escapeHtml(invoice.number ?? '')}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; margin: 32px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .meta { color: #6b7280; font-size: 13px; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border-bottom: 1px solid #e5e7eb; padding: 8px; text-align: left; font-size: 13px; }
  th { background: #f9fafb; }
  .num { text-align: right; }
  .totals { margin-top: 16px; width: 260px; margin-left: auto; }
  .totals td { border: none; padding: 4px 8px; }
  .total { font-weight: bold; font-size: 15px; }
</style>
</head>
<body>
  <h1>Invoice ${escapeHtml(invoice.number ?? '')}</h1>
  <div class="meta">
    ${invoice.clientName ? `<div>Bill to: ${escapeHtml(invoice.clientName)}</div>` : ''}
    ${invoice.issueDate ? `<div>Issue date: ${escapeHtml(formatDate(invoice.issueDate))}</div>` : ''}
    ${invoice.dueDate ? `<div>Due date: ${escapeHtml(formatDate(invoice.dueDate))}</div>` : ''}
  </div>
  <table>
    <thead>
      <tr><th>Description</th><th class="num">Qty</th><th class="num">Unit Price</th><th class="num">Amount</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <table class="totals">
    <tr><td>Subtotal</td><td class="num">${currency(subtotal)}</td></tr>
    <tr><td>Tax (${invoice.taxRate ?? 0}%)</td><td class="num">${currency(tax)}</td></tr>
    <tr class="total"><td>Total</td><td class="num">${currency(total)}</td></tr>
  </table>
</body>
</html>`;
  }, [invoice, items, subtotal, tax, total]);

  const handleDownload = useCallback(() => {
    try {
      setError(null);
      const html = buildHtml();
      const blob = new Blob([html], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `invoice-${invoice.number ?? 'draft'}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to generate invoice PDF.');
    }
  }, [buildHtml, invoice.number]);

  const handlePrint = useCallback(() => {
    try {
      setError(null);
      const printWindow = window.open('', '_blank');
      if (!printWindow) {
        setError('Unable to open print window. Please allow pop-ups.');
        return;
      }
      printWindow.document.write(buildHtml());
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    } catch (err) {
      setError('Failed to open print dialog.');
    }
  }, [buildHtml]);

  const handleGeneratePdf = useCallback(() => {
    setIsGenerating(true);
    setError(null);
    try {
      handleDownload();
    } finally {
      setIsGenerating(false);
    }
  }, [handleDownload]);

  return (
    <div className="invoice-preview" data-testid="invoice-preview">
      <div className="invoice-preview__toolbar">
        <button type="button" onClick={handleGeneratePdf} disabled={isGenerating} data-testid="generate-pdf-button">
          {isGenerating ? 'Generating...' : 'Generate PDF'}
        </button>
        <button type="button" onClick={handleDownload} data-testid="download-pdf-button">
          Download PDF
        </button>
        <button type="button" onClick={handlePrint} data-testid="print-button">
          Print
        </button>
        {onClose && (
          <button type="button" onClick={onClose} data-testid="close-preview-button">
            Close
          </button>
        )}
      </div>

      {error && (
        <div className="invoice-preview__error" role="alert">
          {error}
        </div>
      )}

      <div className="invoice-preview__content" ref={previewRef} data-testid="invoice-preview-content">
        <header className="invoice-preview__header">
          {logoUrl && (
            <OptimizedImage
              src={logoUrl}
              alt={`${invoice.clientName ?? 'Company'} logo`}
              className="invoice-preview__logo"
              width={160}
              height={48}
              sizes="(max-width: 600px) 120px, 160px"
              lazy
            />
          )}
          <h2>Invoice {invoice.number}</h2>
          {invoice.clientName && <p className="invoice-preview__client">{invoice.clientName}</p>}
          <div className="invoice-preview__dates">
            {invoice.issueDate && <span>Issue date: {formatDate(invoice.issueDate)}</span>}
            {invoice.dueDate && <span>Due date: {formatDate(invoice.dueDate)}</span>}
          </div>
        </header>

        <table className="invoice-preview__items">
          <thead>
            <tr>
              <th>Description</th>
              <th>Qty</th>
              <th>Unit Price</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={4}>No items</td>
              </tr>
            ) : (
              items.map((item, index) => (
                <tr key={item.id ?? index}>
                  <td>{item.description}</td>
                  <td>{item.quantity}</td>
                  <td>{currency(item.unitPrice ?? 0)}</td>
                  <td>{currency((item.quantity ?? 0) * (item.unitPrice ?? 0))}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="invoice-preview__totals">
          <div>
            <span>Subtotal</span>
            <span>{currency(subtotal)}</span>
          </div>
          <div>
            <span>Tax ({invoice.taxRate ?? 0}%)</span>
            <span>{currency(tax)}</span>
          </div>
          <div className="invoice-preview__total">
            <span>Total</span>
            <span>{currency(total)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InvoicePreview;
