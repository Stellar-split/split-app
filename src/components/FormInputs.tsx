"use client";

import {
  forwardRef,
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

// ── Shared types ──────────────────────────────────────────────────────────────

type InputMode = "none" | "text" | "decimal" | "numeric" | "tel" | "search" | "email" | "url";

type EnterKeyHint = "enter" | "done" | "go" | "next" | "previous" | "search" | "send";

interface BaseFieldProps {
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  /** Focus the field automatically when an error is present (default: true). */
  focusOnError?: boolean;
}

interface MobileInputProps {
  /** Virtual keyboard hint for the enter key. */
  enterKeyHint?: EnterKeyHint;
  /** Autofill hint, e.g. "email", "tel", "cc-number". */
  autoComplete?: string;
  /** Whether the mobile keyboard should capitalize text. */
  autoCapitalize?: "off" | "none" | "on" | "sentences" | "words" | "characters";
  /** Disable autocorrect on mobile keyboards. */
  autoCorrect?: "on" | "off";
  /** Spellcheck toggle. */
  spellCheck?: boolean;
  /** Input mode hint for the virtual keyboard. */
  inputMode?: InputMode;
}

const mobileDefaults: MobileInputProps = {
  autoCapitalize: "off",
  autoCorrect: "off",
  spellCheck: false,
};

/**
 * Focus the field when an error appears so the user is taken straight to the
 * invalid input (and the mobile keyboard opens on the right field).
 */
function useFocusOnError(
  ref: React.RefObject<HTMLElement | null>,
  error: string | undefined,
  enabled: boolean,
) {
  const hadError = useRef(false);
  useEffect(() => {
    if (error && !hadError.current && enabled) {
      ref.current?.focus();
    }
    hadError.current = !!error;
  }, [error, enabled, ref]);
}

// ── Shared label / helper / error layout ─────────────────────────────────────

function FieldWrapper({
  id,
  label,
  required,
  error,
  helperText,
  children,
}: BaseFieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className="text-sm font-medium text-gray-800 dark:text-gray-200 dark:text-gray-200"
      >
        {label}
        {required && (
          <span className="ml-1 text-red-400" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-400" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${id}-helper`} className="text-xs text-gray-400">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

const inputBase =
  "w-full min-h-11 rounded-lg border bg-gray-800 px-4 py-2 text-sm text-gray-100 placeholder-gray-500 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-gray-100";

const borderClass = (error?: string) =>
  error ? "border-red-500" : "border-gray-600 hover:border-gray-500";

// ── TextInput ─────────────────────────────────────────────────────────────────

export interface TextInputProps
  extends BaseFieldProps,
    MobileInputProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  /** Semantic input type, e.g. "email", "tel", "url", "password", "search". */
  type?: "text" | "email" | "tel" | "url" | "password" | "search";
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  {
    id,
    label,
    error,
    helperText,
    required,
    disabled,
    focusOnError = true,
    type = "text",
    inputMode,
    enterKeyHint,
    autoComplete,
    autoCapitalize,
    autoCorrect,
    spellCheck,
    onFocus,
    onBlur,
    ...rest
  },
  forwardedRef,
) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  useFocusOnError(innerRef, error, focusOnError);

  const setRef = (node: HTMLInputElement | null) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  const resolvedInputMode: InputMode =
    inputMode ??
    (type === "email" ? "email" : type === "tel" ? "tel" : type === "url" ? "url" : "text");

  return (
    <FieldWrapper id={id} label={label} error={error} helperText={helperText} required={required}>
      <input
        ref={setRef}
        id={id}
        type={type}
        inputMode={resolvedInputMode}
        enterKeyHint={enterKeyHint ?? "next"}
        autoComplete={autoComplete ?? "off"}
        autoCapitalize={autoCapitalize ?? mobileDefaults.autoCapitalize}
        autoCorrect={autoCorrect ?? mobileDefaults.autoCorrect}
        spellCheck={spellCheck ?? mobileDefaults.spellCheck}
        required={required}
        disabled={disabled}
        aria-required={required}
        aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
        aria-invalid={!!error}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`${inputBase} ${borderClass(error)}`}
        {...rest}
      />
    </FieldWrapper>
  );
});

// ── NumberInput ───────────────────────────────────────────────────────────────

export interface NumberInputProps
  extends BaseFieldProps,
    MobileInputProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  /** Use "decimal" for amounts, "numeric" for whole numbers. */
  inputMode?: "decimal" | "numeric";
}

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  {
    id,
    label,
    error,
    helperText,
    required,
    disabled,
    focusOnError = true,
    inputMode = "decimal",
    enterKeyHint,
    autoComplete,
    autoCapitalize,
    autoCorrect,
    spellCheck,
    onFocus,
    onBlur,
    ...rest
  },
  forwardedRef,
) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  useFocusOnError(innerRef, error, focusOnError);

  const setRef = (node: HTMLInputElement | null) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return (
    <FieldWrapper id={id} label={label} error={error} helperText={helperText} required={required}>
      <input
        ref={setRef}
        id={id}
        type="number"
        inputMode={inputMode}
        enterKeyHint={enterKeyHint ?? "done"}
        autoComplete={autoComplete ?? "off"}
        autoCapitalize={autoCapitalize ?? mobileDefaults.autoCapitalize}
        autoCorrect={autoCorrect ?? mobileDefaults.autoCorrect}
        spellCheck={spellCheck ?? mobileDefaults.spellCheck}
        required={required}
        disabled={disabled}
        aria-required={required}
        aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
        aria-invalid={!!error}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`${inputBase} ${borderClass(error)}`}
        {...rest}
      />
    </FieldWrapper>
  );
});

// ── Textarea ──────────────────────────────────────────────────────────────────

export interface TextareaProps
  extends BaseFieldProps,
    MobileInputProps,
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, never> {
  id: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    id,
    label,
    error,
    helperText,
    required,
    disabled,
    focusOnError = true,
    inputMode,
    enterKeyHint,
    autoComplete,
    autoCapitalize,
    autoCorrect,
    spellCheck,
    onFocus,
    onBlur,
    ...rest
  },
  forwardedRef,
) {
  const innerRef = useRef<HTMLTextAreaElement | null>(null);
  useFocusOnError(innerRef, error, focusOnError);

  const setRef = (node: HTMLTextAreaElement | null) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return (
    <FieldWrapper id={id} label={label} error={error} helperText={helperText} required={required}>
      <textarea
        ref={setRef}
        id={id}
        inputMode={inputMode ?? "text"}
        enterKeyHint={enterKeyHint ?? "enter"}
        autoComplete={autoComplete ?? "off"}
        autoCapitalize={autoCapitalize ?? "sentences"}
        autoCorrect={autoCorrect ?? "on"}
        spellCheck={spellCheck ?? true}
        required={required}
        disabled={disabled}
        aria-required={required}
        aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
        aria-invalid={!!error}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`${inputBase} min-h-24 resize-y ${borderClass(error)}`}
        {...rest}
      />
    </FieldWrapper>
  );
});

// ── Select ────────────────────────────────────────────────────────────────────

export interface SelectProps
  extends BaseFieldProps,
    Omit<SelectHTMLAttributes<HTMLSelectElement>, never> {
  id: string;
  options: { value: string; label: string }[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    id,
    label,
    error,
    helperText,
    required,
    disabled,
    focusOnError = true,
    options,
    onFocus,
    onBlur,
    ...rest
  },
  forwardedRef,
) {
  const innerRef = useRef<HTMLSelectElement | null>(null);
  useFocusOnError(innerRef, error, focusOnError);

  const setRef = (node: HTMLSelectElement | null) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return (
    <FieldWrapper id={id} label={label} error={error} helperText={helperText} required={required}>
      <select
        ref={setRef}
        id={id}
        required={required}
        disabled={disabled}
        aria-required={required}
        aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
        aria-invalid={!!error}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`${inputBase} ${borderClass(error)}`}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldWrapper>
  );
});

// ── DatePicker ────────────────────────────────────────────────────────────────

export interface DatePickerProps
  extends BaseFieldProps,
    Omit<MobileInputProps, "inputMode">,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker(
  {
    id,
    label,
    error,
    helperText,
    required,
    disabled,
    focusOnError = true,
    enterKeyHint,
    autoComplete,
    autoCapitalize,
    autoCorrect,
    spellCheck,
    onFocus,
    onBlur,
    ...rest
  },
  forwardedRef,
) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  useFocusOnError(innerRef, error, focusOnError);

  const setRef = (node: HTMLInputElement | null) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return (
    <FieldWrapper id={id} label={label} error={error} helperText={helperText} required={required}>
      <input
        ref={setRef}
        id={id}
        type="date"
        role="textbox"
        enterKeyHint={enterKeyHint ?? "done"}
        autoComplete={autoComplete ?? "off"}
        autoCapitalize={autoCapitalize ?? mobileDefaults.autoCapitalize}
        autoCorrect={autoCorrect ?? mobileDefaults.autoCorrect}
        spellCheck={spellCheck ?? mobileDefaults.spellCheck}
        required={required}
        disabled={disabled}
        aria-required={required}
        aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
        aria-invalid={!!error}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`${inputBase} ${borderClass(error)}`}
        {...rest}
      />
    </FieldWrapper>
  );
});

// ── Toggle ────────────────────────────────────────────────────────────────────

export interface ToggleProps extends BaseFieldProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export function Toggle({
  id,
  label,
  error,
  helperText,
  required,
  disabled,
  checked,
  onChange,
}: ToggleProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <label
          htmlFor={id}
          className="text-sm font-medium text-gray-800 dark:text-gray-200 dark:text-gray-200 cursor-pointer"
        >
          {label}
          {required && (
            <span className="ml-1 text-red-400" aria-hidden="true">
              *
            </span>
          )}
        </label>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={checked}
          aria-required={required}
          aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
          disabled={disabled}
          onClick={() => onChange(!checked)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
            checked ? "bg-indigo-600" : "bg-gray-600"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-400" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${id}-helper`} className="text-xs text-gray-400">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

// ── Checkbox ──────────────────────────────────────────────────────────────────

export interface CheckboxProps extends BaseFieldProps {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  {
    id,
    label,
    error,
    helperText,
    required,
    disabled,
    focusOnError = true,
    checked,
    onChange,
  },
  forwardedRef,
) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  useFocusOnError(innerRef, error, focusOnError);

  const setRef = (node: HTMLInputElement | null) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  return (
    <div className="flex flex-col gap-1">
      <label
        htmlFor={id}
        className="inline-flex items-center gap-2 cursor-pointer select-none"
      >
        <input
          ref={setRef}
          id={id}
          type="checkbox"
          checked={checked}
          required={required}
          disabled={disabled}
          aria-required={required}
          aria-describedby={error ? `${id}-error` : helperText ? `${id}-helper` : undefined}
          aria-invalid={!!error}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800"
        />
        <span className="text-sm font-medium text-gray-800 dark:text-gray-200 dark:text-gray-200">
          {label}
          {required && (
            <span className="ml-1 text-red-400" aria-hidden="true">
              *
            </span>
          )}
        </span>
      </label>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-400 ml-6" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${id}-helper`} className="text-xs text-gray-400 ml-6">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
