"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
  /** Dismiss the toast after the action runs. Defaults to true. */
  dismiss?: boolean;
}

export interface ToastOptions {
  message: string;
  title?: string;
  variant?: ToastVariant;
  /** Milliseconds before it dismisses itself. 0 keeps it until dismissed. */
  duration?: number;
  action?: ToastAction;
}

export interface ToastNotificationsApi {
  /** Shows a toast and returns its id. */
  show(options: ToastOptions): string;
  dismiss(id: string): void;
  clear(): void;
}

interface ToastEntry extends Required<Pick<ToastOptions, "message" | "variant" | "duration">> {
  id: string;
  title?: string;
  action?: ToastAction;
}

export type ToastPosition = "top-right" | "top-left" | "bottom-right" | "bottom-left";

const POSITIONS: Record<ToastPosition, string> = {
  "top-right": "top-4 right-4",
  "top-left": "top-4 left-4",
  "bottom-right": "bottom-4 right-4",
  "bottom-left": "bottom-4 left-4",
};

const VARIANT_CLASSES: Record<ToastVariant, string> = {
  success: "bg-green-700",
  error: "bg-red-700",
  warning: "bg-amber-600",
  info: "bg-gray-800",
};

const ToastNotificationsContext = createContext<ToastNotificationsApi | null>(null);

let nextId = 0;

/**
 * ToastNotificationsProvider — stacked toast notifications with auto-dismiss
 * and optional actions. At most `maxVisible` toasts show at once, newest
 * nearest the edge; the rest wait in order and appear as space frees up. A
 * toast's dismiss timer only runs while it is visible, and pauses on hover or
 * keyboard focus so it cannot vanish while being read.
 */
export function ToastNotificationsProvider({
  children,
  maxVisible = 3,
  defaultDuration = 5000,
  position = "top-right",
}: {
  children: ReactNode;
  maxVisible?: number;
  defaultDuration?: number;
  position?: ToastPosition;
}) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);

  const dismiss = useCallback((id: string) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const api = useMemo<ToastNotificationsApi>(
    () => ({
      show: (options) => {
        const id = `toast-${++nextId}`;
        setToasts((all) => [
          ...all,
          {
            id,
            message: options.message,
            title: options.title,
            variant: options.variant ?? "info",
            duration: options.duration ?? defaultDuration,
            action: options.action,
          },
        ]);
        return id;
      },
      dismiss,
      clear: () => setToasts([]),
    }),
    [defaultDuration, dismiss],
  );

  const visible = toasts.slice(0, maxVisible);
  const waiting = toasts.length - visible.length;
  const top = position.startsWith("top");

  return (
    <ToastNotificationsContext.Provider value={api}>
      {children}
      {toasts.length > 0 && (
        <section
          aria-label="Notifications"
          className={`fixed z-50 flex w-full max-w-sm gap-2 ${top ? "flex-col" : "flex-col-reverse"} ${POSITIONS[position]}`}
        >
          {visible.map((toast) => (
            <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
          ))}
          {waiting > 0 && (
            <p className="text-xs text-gray-500 text-center" aria-live="polite">
              +{waiting} more
            </p>
          )}
        </section>
      )}
    </ToastNotificationsContext.Provider>
  );
}

/** One toast: owns its dismiss timer, paused while hovered or focused. */
function ToastItem({ toast, onDismiss }: { toast: ToastEntry; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(toast.duration);
  const startedAt = useRef(0);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (toast.duration <= 0 || paused) return;
    startedAt.current = Date.now();
    const id = setTimeout(() => onDismissRef.current(), remaining.current);
    return () => {
      clearTimeout(id);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, toast.duration]);

  return (
    <div
      role={toast.variant === "error" ? "alert" : "status"}
      aria-live={toast.variant === "error" ? "assertive" : "polite"}
      data-variant={toast.variant}
      className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm text-white shadow-lg animate-slide-up motion-reduce:animate-none ${VARIANT_CLASSES[toast.variant]}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="flex-1">
        {toast.title && <p className="font-semibold">{toast.title}</p>}
        <p>{toast.message}</p>
      </div>
      {toast.action && (
        <button
          type="button"
          className="font-semibold underline focus-visible:ring-2 focus-visible:ring-white rounded"
          onClick={() => {
            toast.action!.onClick();
            if (toast.action!.dismiss !== false) onDismiss();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        aria-label="Dismiss notification"
        className="focus-visible:ring-2 focus-visible:ring-white rounded"
        onClick={onDismiss}
      >
        ✕
      </button>
    </div>
  );
}

/** Access the toast API. Must be used inside a `ToastNotificationsProvider`. */
export function useToastNotifications(): ToastNotificationsApi {
  const ctx = useContext(ToastNotificationsContext);
  if (!ctx) throw new Error("useToastNotifications must be used within a ToastNotificationsProvider");
  return ctx;
}
