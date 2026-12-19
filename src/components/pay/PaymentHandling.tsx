"use client";

import React, { useState } from "react";
import { CheckCircle2, XCircle, RefreshCw, LifeBuoy, Copy, Check, ExternalLink } from "lucide-react";
import Button from "@/components/Button";

export type PaymentStatus = "success" | "failure";

export type PaymentErrorCode =
  | "insufficient_funds"
  | "network_error"
  | "rejected"
  | "expired"
  | "unknown";

export interface PaymentResultDetails {
  status: PaymentStatus;
  amount: string;
  asset: string;
  invoiceId?: string;
  txHash?: string;
  timestamp?: string;
  errorCode?: PaymentErrorCode;
  errorMessage?: string;
  supportReference?: string;
}

export interface PaymentHandlingProps {
  result: PaymentResultDetails;
  maxRetries?: number;
  supportEmail?: string;
  supportUrl?: string;
  onRetry?: () => Promise<void> | void;
  onSwitchMethod?: () => void;
  onViewReceipt?: () => void;
  onDone?: () => void;
}

const ERROR_MESSAGES: Record<PaymentErrorCode, { title: string; guidance: string }> = {
  insufficient_funds: {
    title: "Insufficient balance",
    guidance: "Your wallet does not have enough balance to cover this payment and network fee.",
  },
  network_error: {
    title: "Network connection error",
    guidance: "We could not reach the Stellar network. Please check your connection and try again.",
  },
  rejected: {
    title: "Transaction rejected",
    guidance: "The payment signature was cancelled or declined in your wallet.",
  },
  expired: {
    title: "Payment session expired",
    guidance: "This payment request timed out before confirmation. Start a new attempt to continue.",
  },
  unknown: {
    title: "Payment could not be completed",
    guidance: "An unexpected error occurred while processing your payment.",
  },
};

export default function PaymentHandling({
  result,
  maxRetries = 3,
  supportEmail = "support@stellarsplit.app",
  supportUrl = "/resources/help",
  onRetry,
  onSwitchMethod,
  onViewReceipt,
  onDone,
}: PaymentHandlingProps) {
  const [retrying, setRetrying] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const handleRetry = async () => {
    if (!onRetry || retryCount >= maxRetries) return;
    setRetryError(null);
    setRetrying(true);
    try {
      await onRetry();
      setRetryCount((prev) => prev + 1);
    } catch (err) {
      setRetryCount((prev) => prev + 1);
      setRetryError(err instanceof Error ? err.message : "Retry failed. Please try again.");
    } finally {
      setRetrying(false);
    }
  };

  const handleCopyReference = async (value: string) => {
    try {
      await navigator.clipboard?.writeText(value);
    } catch {
      // Clipboard may be unavailable in non-secure contexts
    }
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  if (result.status === "success") {
    return (
      <section
        aria-label="Payment success"
        className="w-full max-w-lg mx-auto rounded-2xl border border-emerald-500/30 bg-gray-900/90 p-6 sm:p-8 text-gray-100 shadow-xl"
      >
        <div className="text-center mb-6">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" aria-hidden="true" />
          <h1 className="text-2xl font-bold text-white">Payment Successful</h1>
          <p className="text-sm text-gray-400 mt-1">
            Your payment of{" "}
            <span className="font-semibold text-white">
              {result.amount} {result.asset}
            </span>{" "}
            has been confirmed.
          </p>
        </div>

        <dl className="space-y-3 rounded-xl border border-gray-800 bg-gray-800/50 p-4 text-sm mb-6">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-gray-400">Amount Paid</dt>
            <dd className="font-semibold text-white">
              {result.amount} {result.asset}
            </dd>
          </div>
          {result.invoiceId && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-gray-400">Invoice</dt>
              <dd className="font-mono text-gray-200">{result.invoiceId}</dd>
            </div>
          )}
          {result.txHash && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-gray-400">Transaction Hash</dt>
              <dd className="font-mono text-indigo-300 truncate max-w-[220px]" title={result.txHash}>
                {result.txHash}
              </dd>
            </div>
          )}
          {result.timestamp && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-gray-400">Timestamp</dt>
              <dd className="text-gray-200">{result.timestamp}</dd>
            </div>
          )}
        </dl>

        <div className="flex flex-col sm:flex-row gap-3">
          {onViewReceipt && (
            <Button type="button" variant="secondary" fullWidth onClick={onViewReceipt}>
              View Receipt
            </Button>
          )}
          {onDone && (
            <Button type="button" fullWidth onClick={onDone}>
              Done
            </Button>
          )}
        </div>
      </section>
    );
  }

  const code = result.errorCode ?? "unknown";
  const mappedError = ERROR_MESSAGES[code];
  const reference = result.supportReference ?? result.invoiceId ?? "ERR-PAYMENT";
  const retriesExhausted = retryCount >= maxRetries;

  return (
    <section
      aria-label="Payment failure"
      className="w-full max-w-lg mx-auto rounded-2xl border border-red-500/30 bg-gray-900/90 p-6 sm:p-8 text-gray-100 shadow-xl"
    >
      <div className="text-center mb-6">
        <XCircle className="w-12 h-12 text-red-400 mx-auto mb-3" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-white">Payment Failed</h1>
        <p className="text-sm text-gray-400 mt-1">
          We couldn&apos;t process your payment of{" "}
          <span className="font-semibold text-white">
            {result.amount} {result.asset}
          </span>
          .
        </p>
      </div>

      <div
        role="alert"
        className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 mb-5 space-y-1.5"
      >
        <p className="text-sm font-semibold text-red-200">{mappedError.title}</p>
        <p className="text-sm text-red-300/90">
          {result.errorMessage || mappedError.guidance}
        </p>
        {retryError && (
          <p className="text-xs text-red-200 pt-1">Retry error: {retryError}</p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        {onRetry && (
          <Button
            type="button"
            fullWidth
            loading={retrying}
            disabled={retriesExhausted}
            onClick={handleRetry}
          >
            <RefreshCw className="w-4 h-4" />
            {retriesExhausted ? "Retry Limit Reached" : "Retry Payment"}
          </Button>
        )}
        {onSwitchMethod && (
          <Button type="button" variant="secondary" fullWidth onClick={onSwitchMethod}>
            Switch Payment Method
          </Button>
        )}
      </div>

      <div className="rounded-xl border border-gray-800 bg-gray-800/50 p-4 space-y-3 text-sm">
        <div className="flex items-center gap-2 font-semibold text-white">
          <LifeBuoy className="w-4 h-4 text-indigo-400" />
          <span>Need help?</span>
        </div>
        <p className="text-xs text-gray-400">
          Share reference <span className="font-mono text-gray-200">{reference}</span> with our
          support team if the issue persists.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-3">
            <a
              href={`mailto:${supportEmail}?subject=Payment%20Issue%20${encodeURIComponent(reference)}`}
              className="text-indigo-400 hover:text-indigo-300 underline text-xs font-medium"
            >
              {supportEmail}
            </a>
            <a
              href={supportUrl}
              className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 underline text-xs font-medium"
            >
              Help Center
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => handleCopyReference(reference)}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-700 bg-gray-800 px-2.5 py-1 text-xs text-gray-200 hover:bg-gray-700"
          >
            {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedRef ? "Copied" : "Copy Reference"}
          </button>
        </div>
      </div>
    </section>
  );
}
