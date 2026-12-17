"use client";

import { useState } from "react";
import { getActiveNetwork } from "@/lib/networks";
import { sendPaymentReceiptEmail, type EmailSendResult } from "@/lib/paymentReceiptEmailer";

export type ReceiptDownloadFormat = "pdf" | "json" | "html" | "csv";

export interface PaymentReceiptInput {
  invoiceId: string;
  invoiceTitle?: string;
  txHash: string;
  payerAddress: string;
  recipientAddress?: string;
  recipientName?: string;
  amountPaid: number;
  tipAmount?: number;
  asset?: string;
  paidAt?: Date | string;
}

export interface GeneratedPaymentReceipt {
  receiptNumber: string;
  invoiceId: string;
  invoiceTitle?: string;
  txHash: string;
  payerAddress: string;
  recipientAddress?: string;
  recipientName?: string;
  amountPaid: number;
  tipAmount: number;
  totalAmount: number;
  asset: string;
  paidAt: string;
  explorerUrl: string;
}

export function createPaymentReceipt(input: PaymentReceiptInput): GeneratedPaymentReceipt {
  const tipAmount = Math.max(0, input.tipAmount ?? 0);
  const amountPaid = Math.max(0, input.amountPaid);
  const totalAmount = Number((amountPaid + tipAmount).toFixed(7));
  const paidDate =
    input.paidAt instanceof Date
      ? input.paidAt
      : input.paidAt
        ? new Date(input.paidAt)
        : new Date();
  const suffix = input.txHash.slice(0, 8).toUpperCase() || "00000000";

  return {
    receiptNumber: `RCP-${input.invoiceId}-${suffix}`,
    invoiceId: input.invoiceId,
    invoiceTitle: input.invoiceTitle,
    txHash: input.txHash,
    payerAddress: input.payerAddress,
    recipientAddress: input.recipientAddress,
    recipientName: input.recipientName,
    amountPaid,
    tipAmount,
    totalAmount,
    asset: input.asset ?? "USDC",
    paidAt: Number.isNaN(paidDate.getTime()) ? new Date().toISOString() : paidDate.toISOString(),
    explorerUrl: `${getActiveNetwork().explorerTxBase}/${input.txHash}`,
  };
}

export function buildReceiptHtml(receipt: GeneratedPaymentReceipt): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Payment Receipt ${receipt.receiptNumber}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 640px; margin: 32px auto; color: #111827; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { text-align: left; padding: 8px 4px; border-bottom: 1px solid #e5e7eb; }
    .total { font-weight: 700; }
  </style>
</head>
<body>
  <h1>StellarSplit Payment Receipt</h1>
  <p>Receipt #${receipt.receiptNumber}</p>
  <table>
    <tbody>
      <tr><th>Invoice</th><td>${receipt.invoiceTitle ? `${receipt.invoiceTitle} ` : ""}#${receipt.invoiceId}</td></tr>
      <tr><th>Date</th><td>${receipt.paidAt}</td></tr>
      <tr><th>Payer</th><td>${receipt.payerAddress}</td></tr>
      <tr><th>Amount Paid</th><td>${receipt.amountPaid.toFixed(2)} ${receipt.asset}</td></tr>
      <tr><th>Tip</th><td>${receipt.tipAmount.toFixed(2)} ${receipt.asset}</td></tr>
      <tr class="total"><th>Total</th><td>${receipt.totalAmount.toFixed(2)} ${receipt.asset}</td></tr>
      <tr><th>Transaction Hash</th><td>${receipt.txHash}</td></tr>
      <tr><th>Explorer</th><td><a href="${receipt.explorerUrl}">${receipt.explorerUrl}</a></td></tr>
    </tbody>
  </table>
</body>
</html>`;
}

export function buildReceiptCsv(receipt: GeneratedPaymentReceipt): string {
  const headers = [
    "receiptNumber",
    "invoiceId",
    "paidAt",
    "payerAddress",
    "amountPaid",
    "tipAmount",
    "totalAmount",
    "asset",
    "txHash",
  ];
  const values = [
    receipt.receiptNumber,
    receipt.invoiceId,
    receipt.paidAt,
    receipt.payerAddress,
    receipt.amountPaid.toFixed(2),
    receipt.tipAmount.toFixed(2),
    receipt.totalAmount.toFixed(2),
    receipt.asset,
    receipt.txHash,
  ];
  return `${headers.join(",")}\n${values.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")}`;
}

export interface PaymentReceiptGeneratorProps {
  initialInput?: PaymentReceiptInput;
  onExportPdf?: (receipt: GeneratedPaymentReceipt, html: string) => void;
  onDownload?: (format: ReceiptDownloadFormat, receipt: GeneratedPaymentReceipt) => void;
  onSendEmail?: (email: string, receipt: GeneratedPaymentReceipt) => Promise<EmailSendResult>;
}

export default function PaymentReceiptGenerator({
  initialInput,
  onExportPdf,
  onDownload,
  onSendEmail,
}: PaymentReceiptGeneratorProps) {
  const [invoiceId, setInvoiceId] = useState(initialInput?.invoiceId ?? "");
  const [invoiceTitle, setInvoiceTitle] = useState(initialInput?.invoiceTitle ?? "");
  const [txHash, setTxHash] = useState(initialInput?.txHash ?? "");
  const [payerAddress, setPayerAddress] = useState(initialInput?.payerAddress ?? "");
  const [amountPaid, setAmountPaid] = useState(
    initialInput ? String(initialInput.amountPaid) : "",
  );
  const [tipAmount, setTipAmount] = useState(
    initialInput?.tipAmount !== undefined ? String(initialInput.tipAmount) : "0",
  );
  const [asset, setAsset] = useState(initialInput?.asset ?? "USDC");

  const [receipt, setReceipt] = useState<GeneratedPaymentReceipt | null>(() =>
    initialInput ? createPaymentReceipt(initialInput) : null,
  );
  const [formError, setFormError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [emailStatus, setEmailStatus] = useState<{
    type: "idle" | "sending" | "sent" | "error";
    message?: string;
  }>({ type: "idle" });
  const [downloadFormat, setDownloadFormat] = useState<ReceiptDownloadFormat>("pdf");

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amountPaid);
    const parsedTip = Number(tipAmount || "0");
    if (!invoiceId.trim() || !txHash.trim() || !payerAddress.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("Please provide a valid invoice ID, transaction hash, payer address, and amount.");
      return;
    }
    setFormError(null);
    setReceipt(
      createPaymentReceipt({
        invoiceId: invoiceId.trim(),
        invoiceTitle: invoiceTitle.trim() || undefined,
        txHash: txHash.trim(),
        payerAddress: payerAddress.trim(),
        amountPaid: parsedAmount,
        tipAmount: Number.isFinite(parsedTip) && parsedTip >= 0 ? parsedTip : 0,
        asset: asset.trim() || "USDC",
      }),
    );
  };

  const triggerBlobDownload = (content: string, mimeType: string, filename: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = () => {
    if (!receipt) return;
    const html = buildReceiptHtml(receipt);
    onExportPdf?.(receipt, html);
    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (win) {
      win.print?.();
    }
    URL.revokeObjectURL(url);
  };

  const handleDownload = (format: ReceiptDownloadFormat = downloadFormat) => {
    if (!receipt) return;
    if (format === "pdf") {
      handleExportPdf();
    } else if (format === "json") {
      triggerBlobDownload(
        JSON.stringify(receipt, null, 2),
        "application/json",
        `${receipt.receiptNumber}.json`,
      );
    } else if (format === "html") {
      triggerBlobDownload(
        buildReceiptHtml(receipt),
        "text/html",
        `${receipt.receiptNumber}.html`,
      );
    } else if (format === "csv") {
      triggerBlobDownload(
        buildReceiptCsv(receipt),
        "text/csv",
        `${receipt.receiptNumber}.csv`,
      );
    }
    onDownload?.(format, receipt);
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt) return;
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailStatus({ type: "error", message: "Please enter a valid email address." });
      return;
    }

    setEmailStatus({ type: "sending" });
    try {
      const result = onSendEmail
        ? await onSendEmail(trimmed, receipt)
        : await sendPaymentReceiptEmail({
            invoiceId: receipt.invoiceId,
            recipientEmail: trimmed,
            recipientName: receipt.recipientName ?? "Customer",
            recipientAddress: receipt.recipientAddress ?? receipt.payerAddress,
            paymentAmount: receipt.totalAmount.toFixed(7),
            paymentAsset: receipt.asset,
            transactionHash: receipt.txHash,
            payerAddress: receipt.payerAddress,
            paidAt: new Date(receipt.paidAt),
          });

      if (result.success) {
        setEmailStatus({
          type: "sent",
          message: `Receipt sent to ${trimmed}`,
        });
      } else {
        setEmailStatus({
          type: "error",
          message: result.error ?? "Failed to send receipt email.",
        });
      }
    } catch (err) {
      setEmailStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to send receipt email.",
      });
    }
  };

  return (
    <section
      aria-label="Payment receipt generator"
      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 space-y-4"
    >
      <h3 className="text-base font-semibold text-gray-900 dark:text-white">
        Payment Receipt Generator
      </h3>

      {!receipt && (
        <form onSubmit={handleGenerate} className="space-y-3" aria-label="Create receipt form">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs">
              <span className="text-gray-600 dark:text-gray-300">Invoice ID</span>
              <input
                type="text"
                value={invoiceId}
                onChange={(e) => setInvoiceId(e.target.value)}
                placeholder="INV-101"
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block text-xs">
              <span className="text-gray-600 dark:text-gray-300">Invoice Title (optional)</span>
              <input
                type="text"
                value={invoiceTitle}
                onChange={(e) => setInvoiceTitle(e.target.value)}
                placeholder="Design Retainer"
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block text-xs">
              <span className="text-gray-600 dark:text-gray-300">Payer Address</span>
              <input
                type="text"
                value={payerAddress}
                onChange={(e) => setPayerAddress(e.target.value)}
                placeholder="GABC..."
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block text-xs">
              <span className="text-gray-600 dark:text-gray-300">Transaction Hash</span>
              <input
                type="text"
                value={txHash}
                onChange={(e) => setTxHash(e.target.value)}
                placeholder="txhash..."
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block text-xs">
              <span className="text-gray-600 dark:text-gray-300">Amount Paid</span>
              <input
                type="number"
                step="any"
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                placeholder="100.00"
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                <span className="text-gray-600 dark:text-gray-300">Tip</span>
                <input
                  type="number"
                  step="any"
                  value={tipAmount}
                  onChange={(e) => setTipAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
                />
              </label>
              <label className="block text-xs">
                <span className="text-gray-600 dark:text-gray-300">Asset</span>
                <input
                  type="text"
                  value={asset}
                  onChange={(e) => setAsset(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-sm"
                />
              </label>
            </div>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-semibold text-white"
          >
            Generate Receipt
          </button>
        </form>
      )}

      {receipt && (
        <div className="space-y-4">
          <div
            data-testid="receipt-preview"
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-4 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-900 dark:text-white">
                {receipt.receiptNumber}
              </span>
              <span className="text-gray-500 dark:text-gray-400">
                Invoice #{receipt.invoiceId}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Payer</span>
              <span className="font-mono text-gray-900 dark:text-white">{receipt.payerAddress}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Amount Paid</span>
              <span>{receipt.amountPaid.toFixed(2)} {receipt.asset}</span>
            </div>
            {receipt.tipAmount > 0 && (
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Tip</span>
                <span>{receipt.tipAmount.toFixed(2)} {receipt.asset}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-200 dark:border-gray-700 pt-2 font-semibold text-gray-900 dark:text-white">
              <span>Total</span>
              <span>{receipt.totalAmount.toFixed(2)} {receipt.asset}</span>
            </div>
          </div>

          {/* Export & Download options */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportPdf}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white"
            >
              Export PDF
            </button>

            <label className="sr-only" htmlFor="receipt-download-format">
              Download format
            </label>
            <select
              id="receipt-download-format"
              aria-label="Download format"
              value={downloadFormat}
              onChange={(e) => setDownloadFormat(e.target.value as ReceiptDownloadFormat)}
              className="rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-2 text-xs"
            >
              <option value="pdf">PDF</option>
              <option value="json">JSON</option>
              <option value="html">HTML</option>
              <option value="csv">CSV</option>
            </select>

            <button
              type="button"
              onClick={() => handleDownload(downloadFormat)}
              className="rounded-lg border border-gray-300 dark:border-gray-700 px-3 py-2 text-xs font-medium hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              Download Receipt
            </button>
          </div>

          {/* Email support */}
          <form onSubmit={handleSendEmail} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="receipt-email-input">
              Recipient email
            </label>
            <input
              id="receipt-email-input"
              type="email"
              aria-label="Recipient email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="recipient@example.com"
              className="flex-1 min-w-[200px] rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={emailStatus.type === "sending"}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white"
            >
              {emailStatus.type === "sending" ? "Sending…" : "Send Email"}
            </button>
          </form>

          {emailStatus.message && (
            <p
              role={emailStatus.type === "error" ? "alert" : "status"}
              className={`text-xs ${
                emailStatus.type === "error"
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {emailStatus.message}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
