"use client";

import { useRef, useState, useEffect, useCallback } from "react";
import { QRCodeCanvas } from "qrcode.react";

export interface ParsedQRPayload {
  type: "pay" | "verify";
  invoiceId: string;
  amount?: number;
}

export function parseQRPayload(raw: string): ParsedQRPayload | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed, typeof window !== "undefined" ? window.location.origin : "http://localhost");
  } catch {
    return null;
  }

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length < 2) return null;

  const [kind, invoiceId] = segments;
  if (!invoiceId) return null;

  if (kind === "pay") {
    const amountParam = url.searchParams.get("amount");
    const amount = amountParam !== null ? parseFloat(amountParam) : undefined;
    return {
      type: "pay",
      invoiceId,
      amount: amount !== undefined && !isNaN(amount) && amount > 0 ? amount : undefined,
    };
  }

  if (kind === "verify") {
    return { type: "verify", invoiceId };
  }

  return null;
}

export const MIN_AMOUNT = 0.01;

export function clampAmount(value: number, remainingBalance: number): number {
  if (isNaN(value) || value < MIN_AMOUNT) return MIN_AMOUNT;
  if (value > remainingBalance) return remainingBalance;
  return Math.round(value * 100) / 100;
}

interface Props {
  invoiceId: string;
  remainingBalance?: number;
}

export default function InvoiceQR({ invoiceId, remainingBalance }: Props) {
  const qrRef = useRef<HTMLDivElement>(null);
  const balance = remainingBalance ?? 0;
  const [amountInput, setAmountInput] = useState(balance > 0 ? String(balance) : "");
  const [debouncedAmount, setDebouncedAmount] = useState(balance);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<ParsedQRPayload | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopScanner = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  const handleParsedResult = useCallback(
    (parsed: ParsedQRPayload) => {
      setScanResult(parsed);
      if (parsed.type === "pay" && parsed.amount !== undefined) {
        setAmountInput(String(parsed.amount));
      }
      stopScanner();
    },
    [stopScanner]
  );

  const startScanner = useCallback(async () => {
    setScanError(null);
    setScanResult(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setScanError("Camera access is not supported in this browser");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setScanning(true);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      const name = (err as { name?: string })?.name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setScanError("Camera permission denied. Please allow camera access to scan QR codes.");
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setScanError("No camera found on this device.");
      } else {
        setScanError("Unable to access the camera.");
      }
      stopScanner();
    }
  }, [stopScanner]);

  const handleDetectedCode = useCallback(
    (raw: string) => {
      const parsed = parseQRPayload(raw);
      if (!parsed) {
        setScanError("Unrecognized QR code. Please scan an invoice QR code.");
        return;
      }
      handleParsedResult(parsed);
    },
    [handleParsedResult]
  );

  useEffect(() => {
    const parsed = parseFloat(amountInput);
    if (amountInput === "" || isNaN(parsed)) {
      setValidationError(amountInput === "" ? null : "Enter a valid number");
      if (amountInput === "") {
        setDebouncedAmount(0);
      }
      return;
    }
    if (parsed < MIN_AMOUNT) {
      setValidationError(`Minimum amount is ${MIN_AMOUNT}`);
      return;
    }
    if (balance > 0 && parsed > balance) {
      setValidationError(`Maximum is ${balance} (remaining balance)`);
      return;
    }
    setValidationError(null);

    const timer = setTimeout(() => {
      setDebouncedAmount(clampAmount(parsed, balance > 0 ? balance : Infinity));
    }, 300);
    return () => clearTimeout(timer);
  }, [amountInput, balance]);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const qrPayload =
    debouncedAmount > 0
      ? `${origin}/pay/${invoiceId}?amount=${debouncedAmount}`
      : `${origin}/verify/${invoiceId}`;

  const handleDownload = () => {
    const canvas = qrRef.current?.querySelector("canvas") as HTMLCanvasElement;
    if (!canvas) return;

    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = `invoice-${invoiceId}-qr.png`;
    link.click();
  };

  const handleFullAmount = () => {
    if (balance > 0) {
      setAmountInput(String(balance));
    }
  };

  return (
    <section className="mb-8">
      <h2 className="text-lg font-semibold mb-4">Share Invoice</h2>
      <div className="flex flex-col items-center gap-4 bg-gray-900 rounded-lg p-6">
        {balance > 0 && (
          <div className="w-full max-w-xs space-y-2">
            <label htmlFor="qr-amount" className="text-sm text-gray-400">
              Payment amount (USDC)
            </label>
            <div className="flex gap-2">
              <input
                id="qr-amount"
                type="number"
                step="0.01"
                min={MIN_AMOUNT}
                max={balance}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                aria-label="Payment amount"
                className="flex-1 px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleFullAmount}
                className="px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-xs hover:bg-gray-700 transition-colors"
              >
                Full
              </button>
            </div>
            {validationError && (
              <p className="text-xs text-red-400">{validationError}</p>
            )}
          </div>
        )}

        <div ref={qrRef} className="bg-white p-2 rounded-lg">
          <QRCodeCanvas
            value={qrPayload}
            size={200}
            level="H"
            includeMargin
            data-testid="qr-canvas"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
          >
            Download QR Code
          </button>
          <button
            type="button"
            onClick={scanning ? stopScanner : startScanner}
            className="px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-sm font-semibold hover:bg-gray-700 transition-colors"
          >
            {scanning ? "Stop Scanning" : "Scan QR"}
          </button>
        </div>

        {scanning && (
          <div className="w-full max-w-xs space-y-2">
            <video
              ref={videoRef}
              data-testid="qr-scanner-video"
              className="w-full rounded-lg bg-black"
              muted
              playsInline
            />
            <button
              type="button"
              onClick={() => handleDetectedCode(qrPayload)}
              className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-xs hover:bg-gray-700 transition-colors"
            >
              Use Detected Code
            </button>
          </div>
        )}

        {scanError && (
          <p role="alert" className="text-xs text-red-400 text-center">
            {scanError}
          </p>
        )}

        {scanResult && (
          <div className="w-full max-w-xs rounded-lg bg-gray-800 border border-gray-700 p-3 text-xs text-gray-300 space-y-1">
            <p>
              Scanned invoice: <span className="font-mono">{scanResult.invoiceId}</span>
            </p>
            {scanResult.type === "pay" && scanResult.amount !== undefined && (
              <p>Amount: {scanResult.amount} USDC</p>
            )}
            <a
              href={
                scanResult.type === "pay"
                  ? `/pay/${scanResult.invoiceId}${
                      scanResult.amount !== undefined ? `?amount=${scanResult.amount}` : ""
                    }`
                  : `/verify/${scanResult.invoiceId}`
              }
              className="inline-block text-indigo-400 hover:text-indigo-300 underline"
            >
              Open invoice
            </a>
          </div>
        )}

        <p className="text-xs text-gray-400 text-center">
          Scan to view invoice details
        </p>
      </div>
    </section>
  );
}
