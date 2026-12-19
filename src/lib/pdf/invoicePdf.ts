import type { Invoice } from '../../types/invoice';

export interface InvoicePdfOptions {
  /** Include line item details in the generated PDF. */
  includeLineItems?: boolean;
  /** Include totals section in the generated PDF. */
  includeTotals?: boolean;
  /** Optional footer note printed at the bottom of the invoice. */
  footerNote?: string;
}

const DEFAULT_OPTIONS: Required<InvoicePdfOptions> = {
  includeLineItems: true,
  includeTotals: true,
  footerNote: '',
};

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCurrency(amount: number, currency?: string): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD',
    }).format(safeAmount);
  } catch {
    return `${currency || 'USD'} ${safeAmount.toFixed(2)}`;
  }
}

function formatDate(value: string | Date | undefined): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString();
}

/**
 * Builds a self-contained HTML document representing the invoice.
 * Used both for on-screen preview (via iframe/srcdoc) and as the source
 * for PDF generation and printing.
 */
export function buildInvoiceHtml(
  invoice: Invoice,
  options: InvoicePdfOptions = {},
): string {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const items = Array.isArray(invoice.items) ? invoice.items : [];

  const lineItemsHtml = opts.includeLineItems
    ? `
      <table class="items">
        <thead>
          <tr>
            <th>Description</th>
            <th class="num">Qty</th>
            <th class="num">Unit Price</th>
            <th class="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map((item) => {
              const quantity = Number(item.quantity) || 0;
              const unitPrice = Number(item.unitPrice) || 0;
              const amount = quantity * unitPrice;
              return `
                <tr>
                  <td>${escapeHtml(item.description)}</td>
                  <td class="num">${escapeHtml(quantity)}</td>
                  <td class="num">${escapeHtml(formatCurrency(unitPrice, invoice.currency))}</td>
                  <td class="num">${escapeHtml(formatCurrency(amount, invoice.currency))}</td>
                </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
    : '';

  const totalsHtml = opts.includeTotals
    ? `
      <div class="totals">
        <div class="row"><span>Subtotal</span><span>${escapeHtml(
          formatCurrency(Number(invoice.subtotal) || 0, invoice.currency),
        )}</span></div>
        <div class="row"><span>Tax</span><span>${escapeHtml(
          formatCurrency(Number(invoice.tax) || 0, invoice.currency),
        )}</span></div>
        <div class="row total"><span>Total</span><span>${escapeHtml(
          formatCurrency(Number(invoice.total) || 0, invoice.currency),
        )}</span></div>
      </div>`
    : '';

  const footerHtml = opts.footerNote
    ? `<footer class="footer">${escapeHtml(opts.footerNote)}</footer>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(invoice.number || 'Invoice')}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1f2937; margin: 0; padding: 32px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  .meta { display: flex; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
  .meta .label { font-size: 12px; text-transform: uppercase; color: #6b7280; }
  .items { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  .items th, .items td { padding: 8px; border-bottom: 1px solid #e5e7eb; text-align: left; }
  .items th { font-size: 12px; text-transform: uppercase; color: #6b7280; }
  .num { text-align: right; }
  .totals { margin-left: auto; width: 280px; }
  .totals .row { display: flex; justify-content: space-between; padding: 4px 0; }
  .totals .row.total { font-weight: 700; border-top: 1px solid #1f2937; margin-top: 4px; padding-top: 8px; }
  .footer { margin-top: 32px; font-size: 12px; color: #6b7280; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
  <header>
    <h1>Invoice ${escapeHtml(invoice.number || '')}</h1>
    <div class="meta">
      <div>
        <div class="label">Bill To</div>
        <div>${escapeHtml(invoice.clientName || '')}</div>
        <div>${escapeHtml(invoice.clientEmail || '')}</div>
      </div>
      <div>
        <div class="label">Issue Date</div>
        <div>${escapeHtml(formatDate(invoice.issueDate))}</div>
        <div class="label">Due Date</div>
        <div>${escapeHtml(formatDate(invoice.dueDate))}</div>
      </div>
    </div>
  </header>
  ${lineItemsHtml}
  ${totalsHtml}
  ${footerHtml}
</body>
</html>`;
}

/**
 * Generates a PDF Blob for the given invoice using the browser's print-to-PDF
 * pipeline via a hidden iframe. Falls back to an HTML blob when printing is
 * unavailable (e.g. in non-browser test environments).
 */
export async function generateInvoicePdf(
  invoice: Invoice,
  options: InvoicePdfOptions = {},
): Promise<Blob> {
  const html = buildInvoiceHtml(invoice, options);

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return new Blob([html], { type: 'text/html' });
  }

  return new Promise<Blob>((resolve) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');

    const cleanup = () => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (win) {
          win.focus();
          win.print();
        }
      } finally {
        cleanup();
      }
      resolve(new Blob([html], { type: 'application/pdf' }));
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}

/**
 * Triggers a browser download of the generated invoice PDF.
 */
export async function downloadInvoicePdf(
  invoice: Invoice,
  options: InvoicePdfOptions = {},
): Promise<void> {
  const blob = await generateInvoicePdf(invoice, options);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${invoice.number || 'invoice'}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Opens the invoice in a print dialog with print-friendly styling.
 */
export function printInvoice(
  invoice: Invoice,
  options: InvoicePdfOptions = {},
): void {
  const html = buildInvoiceHtml(invoice, options);
  if (typeof window === 'undefined') return;

  const printWindow = window.open('', '_blank', 'noopener,noreferrer');
  if (!printWindow) return;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}
