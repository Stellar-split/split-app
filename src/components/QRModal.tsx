"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import FocusTrap from "./FocusTrap";
import { QRCodeCanvas } from "qrcode.react";
import { isWalletConnected } from "@/lib/freighter";
import { ARManager, type ARDetection } from "@/lib/augmentedReality";

export type WalletConnectStatus =
  | "idle"
  | "connecting"
  | "awaiting_scan"
  | "session_approved"
  | "timeout"
  | "error";

export type QRScanAction =
  | { type: "wallet_uri"; uri: string }
  | { type: "stellar_address"; address: string }
  | { type: "payment_link"; url: string; invoiceId?: string }
  | { type: "url"; url: string }
  | { type: "text"; text: string };

export type QRScanResult = {
  raw: string;
  action: QRScanAction;
};

type QRModalProps = {
  open: boolean;
  uri: string;
  status?: WalletConnectStatus;
  errorMessage?: string;
  onClose: () => void;
  onCopied?: () => void;
  onRetry?: () => void;
  onConnected?: () => void;
  /** Delay in ms between wallet connection status polls. Defaults to 2000. */
  pollingInterval?: number;
  /** Called when a scanned QR payload is parsed into an action. */
  onScanResult?: (result: QRScanResult) => void;
  /** Called when a scanned payload is a wallet URI that should be connected. */
  onWalletUriScanned?: (uri: string) => void;
  /** Called when a scanned payload is a payment/invoice link to navigate to. */
  onNavigate?: (url: string) => void;
};

const STELLAR_ADDRESS_RE = /^G[A-Z2-7]{55}$/;

/**
 * Parse a decoded QR payload into a structured action.
 * Supports wallet URIs (e.g. walletconnect:), Stellar addresses,
 * payment/invoice links, generic URLs, and plain text.
 */
export function parseQRPayload(raw: string): QRScanAction {
  const text = raw.trim();
  if (!text) return { type: "text", text: "" };

  if (/^walletconnect:/i.test(text)) {
    return { type: "wallet_uri", uri: text };
  }

  if (STELLAR_ADDRESS_RE.test(text)) {
    return { type: "stellar_address", address: text };
  }

  if (/^https?:\/\//i.test(text)) {
    try {
      const url = new URL(text);
      const invoiceId =
        url.searchParams.get("invoice") ??
        url.searchParams.get("invoiceId") ??
        undefined;
      if (
        /(^|\/)(invoice|pay|payment)s?(\/|$)/i.test(url.pathname) ||
        invoiceId
      ) {
        return { type: "payment_link", url: text, invoiceId };
      }
      return { type: "url", url: text };
    } catch {
      return { type: "text", text };
    }
  }

  return { type: "text", text };
}

type DetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

function getBarcodeDetector(): DetectorLike | null {
  const Ctor = (
    globalThis as unknown as {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => DetectorLike;
    }
  ).BarcodeDetector;
  if (typeof Ctor !== "function") return null;
  try {
    return new Ctor({ formats: ["qr_code"] });
  } catch {
    try {
      return new Ctor();
    } catch {
      return null;
    }
  }
}

async function decodeWithLibrary(
  canvas: HTMLCanvasElement,
): Promise<string | null> {
  try {
    const mod = (await import("jsqr")) as unknown as {
      default?: (data: Uint8ClampedArray, w: number, h: number) => {
        data?: string;
      } | null;
      jsQR?: (data: Uint8ClampedArray, w: number, h: number) => {
        data?: string;
      } | null;
    };
    const jsQR = mod.default ?? mod.jsQR;
    if (typeof jsQR !== "function") return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const { width, height } = canvas;
    if (!width || !height) return null;
    const image = ctx.getImageData(0, 0, width, height);
    const result = jsQR(image.data, width, height);
    return result?.data ?? null;
  } catch {
    return null;
  }
}

const STATUS_TEXT: Record<WalletConnectStatus, string> = {
  idle: "Preparing connection…",
  connecting: "Connecting to WalletConnect…",
  awaiting_scan: "Waiting for wallet to scan and approve…",
  session_approved: "Session approved. Closing…",
  timeout: "Connection timed out. The QR code may have expired.",
  error: "Something went wrong while connecting.",
};

export default function QRModal({
  open,
  uri,
  status = "awaiting_scan",
  errorMessage,
  onClose,
  onCopied,
  onRetry,
  onConnected,
  pollingInterval = 2000,
  enableAR = false,
  onARDetected,
}: QRModalProps) {
  const firedRef = useRef(false);
  const callbacksRef = useRef({ onConnected, onClose });
  const [arActive, setArActive] = useState(false);
  const [arError, setArError] = useState<string | null>(null);
  const [arDetections, setArDetections] = useState<ARDetection[]>([]);
  const arContainerRef = useRef<HTMLDivElement | null>(null);
  const arManagerRef = useRef<ARManager | null>(null);
  const onARDetectedRef = useRef(onARDetected);

  useEffect(() => {
    onARDetectedRef.current = onARDetected;
  }, [onARDetected]);

  // Tear down the AR session whenever the modal closes or AR is disabled.
  useEffect(() => {
    if (!open || !enableAR) {
      arManagerRef.current?.stop();
      arManagerRef.current = null;
      setArActive(false);
      setArDetections([]);
      setArError(null);
    }
  }, [open, enableAR]);

  // Clean up on unmount.
  useEffect(() => {
    return () => {
      arManagerRef.current?.stop();
      arManagerRef.current = null;
    };
  }, []);

  const startAR = async () => {
    if (!arContainerRef.current) return;
    setArError(null);
    try {
      const manager = new ARManager({
        container: arContainerRef.current,
        onDetections: (detections) => {
          setArDetections(detections);
          detections.forEach((d) => onARDetectedRef.current?.(d));
        },
      });
      arManagerRef.current = manager;
      await manager.start();
      setArActive(true);
    } catch (e) {
      arManagerRef.current?.stop();
      arManagerRef.current = null;
      setArActive(false);
      setArError(
        e instanceof Error ? e.message : "Unable to access the camera for AR scanning."
      );
    }
  };

  const stopAR = () => {
    arManagerRef.current?.stop();
    arManagerRef.current = null;
    setArActive(false);
    setArDetections([]);
  };

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<QRScanResult | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanHandledRef = useRef(false);
  const scanCallbacksRef = useRef({
    onScanResult,
    onWalletUriScanned,
    onNavigate,
    onConnected,
    onClose,
  });

  useEffect(() => {
    callbacksRef.current = { onConnected, onClose };
  }, [onConnected, onClose]);

  useEffect(() => {
    scanCallbacksRef.current = {
      onScanResult,
      onWalletUriScanned,
      onNavigate,
      onConnected,
      onClose,
    };
  }, [onScanResult, onWalletUriScanned, onNavigate, onConnected, onClose]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  const handleDecoded = useCallback((raw: string) => {
    if (scanHandledRef.current) return;
    const action = parseQRPayload(raw);
    const result: QRScanResult = { raw, action };
    scanHandledRef.current = true;
    setScanResult(result);
    stopCamera();

    const cbs = scanCallbacksRef.current;
    cbs.onScanResult?.(result);

    switch (action.type) {
      case "wallet_uri":
        cbs.onWalletUriScanned?.(action.uri);
        break;
      case "payment_link":
      case "url":
        cbs.onNavigate?.(action.url);
        break;
      case "stellar_address":
        cbs.onConnected?.();
        break;
      default:
        break;
    }
  }, [stopCamera]);

  const startScanning = useCallback(async () => {
    setScanError(null);
    setScanResult(null);
    scanHandledRef.current = false;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setScanError("Camera is not available on this device.");
      return;
    }

    setScanning(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Autoplay may be blocked; detection still runs on frames.
        }
      }

      const detector = getBarcodeDetector();
      const canvas = canvasRef.current;

      const tick = async () => {
        if (scanHandledRef.current || !streamRef.current) return;
        const v = videoRef.current;
        const c = canvasRef.current ?? canvas;
        if (v && c && v.readyState >= 2 && v.videoWidth && v.videoHeight) {
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext("2d");
          if (ctx) {
            ctx.drawImage(v, 0, 0, c.width, c.height);
            let decoded: string | null = null;
            if (detector) {
              try {
                const codes = await detector.detect(c);
                decoded = codes?.[0]?.rawValue ?? null;
              } catch {
                decoded = null;
              }
            }
            if (!decoded) {
              decoded = await decodeWithLibrary(c);
            }
            if (decoded) {
              handleDecoded(decoded);
              return;
            }
          }
        }
        if (!scanHandledRef.current && streamRef.current) {
          scanTimerRef.current = setTimeout(tick, 250);
        }
      };

      scanTimerRef.current = setTimeout(tick, 250);
    } catch (err) {
      stopCamera();
      const name = (err as { name?: string } | null)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setScanError("Camera permission denied. Enable access to scan QR codes.");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setScanError("No camera found on this device.");
      } else {
        setScanError("Unable to access the camera.");
      }
    }
  }, [handleDecoded, stopCamera]);

  // Stop the camera and reset scanning state when the modal closes or unmounts.
  useEffect(() => {
    if (!open) {
      stopCamera();
      setScanError(null);
      setScanResult(null);
      scanHandledRef.current = false;
    }
    return () => {
      stopCamera();
    };
  }, [open, stopCamera]);

  // Poll the wallet connection while the modal is open and awaiting approval.
  useEffect(() => {
    if (!open) {
      firedRef.current = false;
      return;
    }
    if (status === "session_approved" || status === "timeout" || status === "error") {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const check = async () => {
      try {
        const connected = await isWalletConnected();
        if (cancelled || firedRef.current) return;
        if (connected) {
          firedRef.current = true;
          callbacksRef.current.onConnected?.();
          callbacksRef.current.onClose();
          return;
        }
      } catch {
        // Ignore transient wallet errors and keep polling.
      }
      if (!cancelled) {
        timer = setTimeout(check, pollingInterval);
      }
    };

    // Wait a full pollingInterval before the first check so callers can
    // rely on pollingInterval as the minimum delay before any wallet call.
    timer = setTimeout(check, pollingInterval);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [open, status, pollingInterval]);

  // Close the modal once the parent reports a successful session approval.
  useEffect(() => {
    if (!open) {
      firedRef.current = false;
      return;
    }
    if (status === "session_approved" && !firedRef.current) {
      firedRef.current = true;
      onConnected?.();
      onClose();
    }
  }, [open, status, onConnected, onClose]);

  if (!open) return null;

  const isBusy = status === "idle" || status === "connecting";
  const isAwaiting = status === "awaiting_scan";
  const isTimeout = status === "timeout";
  const isError = status === "error";
  const canShowQR = !!uri && !isTimeout && !isError;
  const statusText = isError && errorMessage ? errorMessage : STATUS_TEXT[status];
  const showScanner = scanning || !!scanError || !!scanResult;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(uri);
      onCopied?.();
    } catch (e) {
      console.error(e);
      // Fallback: best-effort prompt
      try {
        window.prompt("Copy URI:", uri);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:w-[420px] bg-gray-900 rounded-2xl shadow-xl border border-gray-800"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
          <h2 className="text-sm font-semibold text-gray-200">
            Scan to connect
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-gray-800 text-gray-300"
            aria-label="Close QR modal"
          >
            ✕
          </button>
        </div>

        <div className="px-4 py-5">
          <div className="flex flex-col items-center gap-4">
            {showScanner ? (
              <div className="w-[260px] max-w-full">
                <div className="relative overflow-hidden rounded-xl border border-gray-800 bg-black">
                  <video
                    ref={videoRef}
                    data-testid="qr-scanner-video"
                    className="h-[240px] w-full object-cover"
                    playsInline
                    muted
                  />
                  <canvas ref={canvasRef} className="hidden" />
                  {scanning && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="h-40 w-40 rounded-lg border-2 border-indigo-400/80" />
                    </div>
                  )}
                </div>
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3 text-center text-xs text-gray-400"
                >
                  {scanError
                    ? scanError
                    : scanResult
                      ? `Scanned: ${scanResult.raw}`
                      : "Point your camera at a QR code…"}
                </div>
                <div className="mt-3 flex gap-2">
                  {!scanning && (
                    <button
                      onClick={startScanning}
                      className="flex-1 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
                    >
                      {scanError || scanResult ? "Scan again" : "Start scanning"}
                    </button>
                  )}
                  <button
                    onClick={() => {
                      stopCamera();
                      setScanError(null);
                      setScanResult(null);
                      scanHandledRef.current = false;
                    }}
                    className="flex-1 px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold transition-colors"
                  >
                    {scanning ? "Stop scanning" : "Show QR"}
                  </button>
                </div>
              </div>
            ) : canShowQR ? (
              <div className="relative bg-white rounded-xl p-3 w-[260px] max-w-full">
                <QRCodeCanvas
                  value={uri}
                  size={240}
                  level="M"
                  includeMargin={false}
                />
                {(isBusy || isAwaiting) && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/70">
                    <span
                      className="h-8 w-8 animate-spin rounded-full border-2 border-gray-400 border-t-transparent"
                      aria-hidden="true"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-[264px] w-[260px] max-w-full items-center justify-center rounded-xl border border-gray-800 bg-gray-950 px-4 text-center">
                <p className="text-sm text-gray-300">{statusText}</p>
              </div>
            )}

            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-xs text-gray-400"
            >
              {(isBusy || isAwaiting) && (
                <span
                  className="h-3 w-3 animate-spin rounded-full border border-gray-500 border-t-transparent"
                  aria-hidden="true"
                />
              )}
              <span>{statusText}</span>
            </div>

            {canShowQR && !showScanner && (
              <div className="w-full">
                <button
                  onClick={startScanning}
                  className="w-full mb-2 px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
                >
                  Scan QR code
                </button>
                <button
                  onClick={handleCopy}
                  className="w-full px-4 py-3 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold transition-colors"
                >
                  Copy URI
                </button>

                <p className="mt-3 text-xs text-gray-400 break-all font-mono">
                  {uri}
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-gray-800 flex flex-col gap-2">
          {!canShowQR && !showScanner && (
            <button
              onClick={startScanning}
              className="w-full px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition-colors"
            >
              Scan QR code
            </button>
          )}
          {(isTimeout || isError) && onRetry && (
            <button
              onClick={onRetry}
              className="w-full px-4 py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold text-white transition-colors"
            >
              Retry
            </button>
          )}
          <button
            onClick={onClose}
            className="w-full px-4 py-3 rounded-lg bg-transparent hover:bg-gray-800 border border-gray-800 text-sm font-semibold text-gray-200 transition-colors"
          >
            {isTimeout || isError ? "Cancel" : "Dismiss"}
          </button>
        </div>
      </div>
    </div>
  );
}
