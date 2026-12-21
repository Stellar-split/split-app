"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Modal from "@/components/ui/Modal";

export type DialogVariant = "info" | "success" | "warning" | "danger";

interface BaseDialogOptions {
  title: string;
  /** Body text under the title. */
  description?: ReactNode;
  /** Visual tone; `danger` styles the confirm button as destructive. */
  variant?: DialogVariant;
}

export interface AlertOptions extends BaseDialogOptions {
  okLabel?: string;
}

export interface ConfirmOptions extends BaseDialogOptions {
  confirmLabel?: string;
  cancelLabel?: string;
}

export interface FormField {
  name: string;
  label: string;
  type?: "text" | "email" | "number" | "textarea";
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
}

export interface FormDialogOptions extends BaseDialogOptions {
  fields: FormField[];
  submitLabel?: string;
  cancelLabel?: string;
}

export interface DialogApi {
  /** Shows a message with a single button. Resolves when it is dismissed. */
  alert(options: AlertOptions): Promise<void>;
  /** Asks a yes/no question. Resolves `true` on confirm, `false` on cancel, Escape or backdrop. */
  confirm(options: ConfirmOptions): Promise<boolean>;
  /** Collects field values. Resolves the values on submit, or `null` when cancelled. */
  form(options: FormDialogOptions): Promise<Record<string, string> | null>;
}

type Pending =
  | { kind: "alert"; options: AlertOptions; resolve: (v: void) => void }
  | { kind: "confirm"; options: ConfirmOptions; resolve: (v: boolean) => void }
  | { kind: "form"; options: FormDialogOptions; resolve: (v: Record<string, string> | null) => void };

const DialogContext = createContext<DialogApi | null>(null);

const VARIANT_ACCENT: Record<DialogVariant, string> = {
  info: "border-t-4 border-t-indigo-500",
  success: "border-t-4 border-t-green-500",
  warning: "border-t-4 border-t-amber-500",
  danger: "border-t-4 border-t-red-500",
};

const PRIMARY_BUTTON: Record<DialogVariant, string> = {
  info: "bg-indigo-600 hover:bg-indigo-700",
  success: "bg-green-600 hover:bg-green-700",
  warning: "bg-amber-600 hover:bg-amber-700",
  danger: "bg-red-600 hover:bg-red-700",
};

/**
 * DialogProvider — renders alert, confirm and form dialogs requested through
 * `useDialog()`, one at a time in request order. Dialogs open with a fade/scale
 * transition and play it in reverse for `animationMs` before unmounting, so the
 * promise resolves once the dialog has visibly closed.
 */
export function DialogProvider({ children, animationMs = 150 }: { children: ReactNode; animationMs?: number }) {
  const [queue, setQueue] = useState<Pending[]>([]);
  const [phase, setPhase] = useState<"entering" | "open" | "closing">("entering");
  const closingRef = useRef(false);
  const current = queue[0];

  useEffect(() => {
    if (!current) return;
    closingRef.current = false;
    setPhase("entering");
    // Next frame: flip to "open" so the enter transition runs.
    const id = setTimeout(() => setPhase("open"), 10);
    return () => clearTimeout(id);
  }, [current]);

  const close = useCallback(
    (settle: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      setPhase("closing");
      setTimeout(() => {
        settle();
        setQueue((q) => q.slice(1));
      }, animationMs);
    },
    [animationMs],
  );

  const api = useRef<DialogApi>({
    alert: (options) => new Promise((resolve) => setQueue((q) => [...q, { kind: "alert", options, resolve }])),
    confirm: (options) => new Promise((resolve) => setQueue((q) => [...q, { kind: "confirm", options, resolve }])),
    form: (options) => new Promise((resolve) => setQueue((q) => [...q, { kind: "form", options, resolve }])),
  }).current;

  const cancel = () => {
    if (!current) return;
    if (current.kind === "alert") close(() => current.resolve());
    else if (current.kind === "confirm") close(() => current.resolve(false));
    else close(() => current.resolve(null));
  };

  const variant = current?.options.variant ?? "info";
  const animation =
    phase === "open" ? "opacity-100 scale-100" : "opacity-0 scale-95";

  return (
    <DialogContext.Provider value={api}>
      {children}
      {current && (
        <Modal
          open
          onClose={cancel}
          title={current.options.title}
          className={`transition duration-150 ease-out motion-reduce:transition-none ${animation} ${VARIANT_ACCENT[variant]}`}
        >
          <div data-testid="dialog-body" data-state={phase} data-variant={variant} className="flex flex-col gap-4">
            {current.options.description && (
              <div className="text-sm text-gray-600 dark:text-gray-300">{current.options.description}</div>
            )}
            {current.kind === "alert" && (
              <div className="flex justify-end">
                <button type="button" className={`rounded-lg px-4 py-2 text-white ${PRIMARY_BUTTON[variant]}`} onClick={() => close(() => current.resolve())}>
                  {current.options.okLabel ?? "OK"}
                </button>
              </div>
            )}
            {current.kind === "confirm" && (
              <div className="flex justify-end gap-2">
                <button type="button" className="rounded-lg px-4 py-2 border border-gray-300 dark:border-gray-600" onClick={cancel}>
                  {current.options.cancelLabel ?? "Cancel"}
                </button>
                <button type="button" className={`rounded-lg px-4 py-2 text-white ${PRIMARY_BUTTON[variant]}`} onClick={() => close(() => current.resolve(true))}>
                  {current.options.confirmLabel ?? "Confirm"}
                </button>
              </div>
            )}
            {current.kind === "form" && (
              <DialogForm
                key={current.options.title}
                options={current.options}
                variant={variant}
                onCancel={cancel}
                onSubmit={(values) => close(() => current.resolve(values))}
              />
            )}
          </div>
        </Modal>
      )}
    </DialogContext.Provider>
  );
}

/** Fields of a form dialog, with required-field validation before submit. */
function DialogForm({
  options,
  variant,
  onCancel,
  onSubmit,
}: {
  options: FormDialogOptions;
  variant: DialogVariant;
  onCancel: () => void;
  onSubmit: (values: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(options.fields.map((f) => [f.name, f.defaultValue ?? ""])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const missing: Record<string, string> = {};
    for (const f of options.fields) {
      if (f.required && !values[f.name]?.trim()) missing[f.name] = `${f.label} is required`;
    }
    setErrors(missing);
    if (Object.keys(missing).length === 0) onSubmit(values);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {options.fields.map((f) => {
        const id = `dialog-field-${f.name}`;
        const errorId = `${id}-error`;
        const common = {
          id,
          name: f.name,
          value: values[f.name] ?? "",
          placeholder: f.placeholder,
          required: f.required,
          "aria-invalid": errors[f.name] ? true : undefined,
          "aria-describedby": errors[f.name] ? errorId : undefined,
          onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [f.name]: e.target.value })),
          className: "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent px-3 py-2",
        };
        return (
          <div key={f.name} className="flex flex-col gap-1">
            <label htmlFor={id} className="text-sm font-medium">{f.label}</label>
            {f.type === "textarea" ? <textarea {...common} /> : <input type={f.type ?? "text"} {...common} />}
            {errors[f.name] && <p id={errorId} role="alert" className="text-xs text-red-600">{errors[f.name]}</p>}
          </div>
        );
      })}
      <div className="flex justify-end gap-2">
        <button type="button" className="rounded-lg px-4 py-2 border border-gray-300 dark:border-gray-600" onClick={onCancel}>
          {options.cancelLabel ?? "Cancel"}
        </button>
        <button type="submit" className={`rounded-lg px-4 py-2 text-white ${PRIMARY_BUTTON[variant]}`}>
          {options.submitLabel ?? "Submit"}
        </button>
      </div>
    </form>
  );
}

/** Access the dialog API. Must be used inside a `DialogProvider`. */
export function useDialog(): DialogApi {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialog must be used within a DialogProvider");
  return ctx;
}
