"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import FocusTrap from "./FocusTrap";
import { useToast } from "@/contexts/ToastContext";
import { parseQRPayload, type ParsedQRPayload } from "@/lib/qrCodeScanner";

// Lazy load QRCodeCanvas to satisfy client-side lazy-loading criteria
const QRCodeCanvas = dynamic(
  () => import("qrcode.react").then((m) => m.QRCodeCanvas),
  { ssr: false }
);

interface Props {
  open: boolean;
  invoiceId: string;
  /** Invoice title; falls back to "Invoice #<id>" when absent */
  invoiceTitle?: string;
  /** Formatted total amount string, e.g. "250.00 USDC" */
  totalAmount?: string;
  onClose: () => void;
}

export default function InvoiceShareQRModal({ open, invoiceId, invoiceTitle, totalAmount, onClose }: Props) {
  const toast = useToast();
  const canvasRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const stopScanning = useCallback(() => {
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

  // Release camera resources whenever the modal closes or unmounts
  useEffect(() => {
    if (!open) {
      stopScanning();
      setScanError(null);
    }
    return () => {
      stopScanning();
    };
  }, [open, stopScanning]);

  const handleScannedPayload = useCallback(
    async (rawValue: string) => {
      const parsed: ParsedQRPayload | null = parseQRPayload(rawValue);
      if (!parsed) {
        toast.error("Scanned QR code is not a valid invoice link.");
        return;
      }

      stopScanning();

      if (parsed.type === "invoice" && parsed.invoiceId) {
        toast.success(`Opening invoice #${parsed.invoiceId}...`);
        if (typeof window !== "undefined") {
          window.location.assign(parsed.url);
        }
        return;
      }

      try {
        await navigator.clipboard.writeText(parsed.url);
        toast.success("Scanned link copied to clipboard!");
      } catch {
        toast.success(`Scanned link: ${parsed.url}`);
      }
    },
    [stopScanning, toast]
  );

  const startScanning = useCallback(async () => {
    setScanError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setScanError("Camera access is not supported in this browser.");
      toast.error("Camera access is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }

      const detectorCtor =
        typeof window !== "undefined"
          ? (window as unknown as { BarcodeDetector?: new (opts?: { formats?: string[] }) => { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector
          : undefined;

      if (!detectorCtor) {
        setScanError("QR detection is not supported in this browser.");
        toast.error("QR detection is not supported in this browser.");
        stopScanning();
        return;
      }

      const detector = new detectorCtor({ formats: ["qr_code"] });

      const tick = async () => {
        const currentVideo = videoRef.current;
        if (!currentVideo || !streamRef.current) return;
        if (currentVideo.readyState === currentVideo.HAVE_ENOUGH_DATA) {
          try {
            const results = await detector.detect(currentVideo);
            const rawValue = results.find((r) => typeof r.rawValue === "string" && r.rawValue.length > 0)?.rawValue;
            if (rawValue) {
              await handleScannedPayload(rawValue);
              return;
            }
          } catch {
            // Ignore transient detection errors and keep scanning
          }
        }
        rafRef.current = requestAnimationFrame(() => {
          void tick();
        });
      };

      rafRef.current = requestAnimationFrame(() => {
        void tick();
      });
    } catch (e) {
      console.error(e);
      setScanError("Unable to access the camera. Please check permissions.");
      toast.error("Unable to access the camera. Please check permissions.");
      stopScanning();
    }
  }, [handleScannedPayload, stopScanning, toast]);

  if (!open) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const previewUrl = `${origin}/invoice/${invoiceId}/preview`;

  const handleDownload = () => {
    const canvas = canvasRef.current?.querySelector("canvas");
    if (!canvas) {
      toast.error("QR code not ready for download.");
      return;
    }

    try {
      const url = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = url;
      link.download = `invoice-${invoiceId}-qr.png`;
      link.click();
      toast.success("QR code downloaded successfully!");
    } catch (e) {
      console.error(e);
      toast.error("Failed to download QR code.");
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(previewUrl);
      toast.success("Public invoice preview link copied!");
    } catch (e) {
      console.error(e);
      try {
        window.prompt("Copy link:", previewUrl);
        toast.success("Link shown in prompt!");
      } catch {
        toast.error("Failed to copy link.");
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <FocusTrap onClose={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          className="w-full sm:w-[420px] bg-gray-900 rounded-2xl shadow-xl border border-gray-800 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between px-4 py-3 border-b border-gray-800">
            <div className="flex flex-col gap-0.5 min-w-0 pr-2">
              <h2
                className="text-sm font-semibold text-gray-200 truncate"
                title={invoiceTitle ?? `Invoice #${invoiceId}`}
              >
                {invoiceTitle ?? `Invoice #${invoiceId}`}
              </h2>
              {totalAmount && (
                <p className="text-xs text-gray-400 truncate" aria-label={`Total: ${totalAmount}`}>
                  {totalAmount}
                </p>
              )}
              <p className="text-xs text-gray-500">Share via QR Code</p>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-gray-800 text-gray-300 transition-colors shrink-0"
              aria-label="Close share QR modal"
            >
              ✕
            </button>
          </div>

          {/* QR Code Body */}
          <div className="px-4 py-6 flex flex-col items-center gap-6">
            <div
              ref={canvasRef}
              className="bg-white p-3 rounded-xl shadow-inner flex items-center justify-center"
              style={{ width: "264px", height: "264px" }}
            >
              <QRCodeCanvas
                value={previewUrl}
                size={240}
                level="Q" // High level allows for logo excavation
                includeMargin={false}
                imageSettings={{
                  src: "/icons/icon-192.png",
                  height: 40,
                  width: 40,
                  excavate: true,
                }}
              />
            </div>

            <div className="w-full flex flex-col gap-3">
              <button
                type="button"
                onClick={handleDownload}
                className="w-full px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold text-white transition-colors shadow-lg shadow-indigo-600/10"
              >
                Download QR
              </button>

              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full px-4 py-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold text-gray-200 transition-colors border border-gray-700"
              >
                Copy Link
              </button>

              <button
                type="button"
                onClick={scanning ? stopScanning : startScanning}
                className="w-full px-4 py-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold text-gray-200 transition-colors border border-gray-700"
              >
                {scanning ? "Stop Scanning" : "Scan QR Code"}
              </button>
            </div>

            {(scanning || scanError) && (
              <div className="w-full flex flex-col items-center gap-2">
                <div
                  className="relative w-full max-w-[264px] aspect-square rounded-xl overflow-hidden bg-black border border-gray-700"
                  style={{ display: scanning ? "block" : "none" }}
                >
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                    aria-label="QR code scanner camera preview"
                  />
                </div>
                {scanError && (
                  <p role="alert" className="text-xs text-red-400 text-center">
                    {scanError}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-3 border-t border-gray-800 bg-gray-950/20">
            <button
              onClick={onClose}
              className="w-full px-4 py-2.5 rounded-lg bg-transparent hover:bg-gray-800 border border-gray-850 text-sm font-semibold text-gray-400 hover:text-gray-200 transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      </FocusTrap>
    </div>
  );
}
