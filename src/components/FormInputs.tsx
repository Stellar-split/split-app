"use client";

import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { useVoiceInput } from "../hooks/useVoiceInput";

// ── Shared types ──────────────────────────────────────────────────────────────

type InputMode = "none" | "text" | "decimal" | "numeric" | "tel" | "search" | "email" | "url";

type EnterKeyHint = "enter" | "done" | "go" | "next" | "previous" | "search" | "send";

interface BaseFieldProps {
  label: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  /** Whether the field has been interacted with (blurred at least once). */
  touched?: boolean;
  /** Whether the field value has been modified from its initial value. */
  dirty?: boolean;
  /** Whether the current value passes all validation rules. */
  valid?: boolean;
}

// ── Shared label / helper / error layout ─────────────────────────────────────

function FieldWrapper({
  id,
  label,
  required,
  error,
  helperText,
  touched,
  dirty,
  valid,
  children,
}: BaseFieldProps & { id: string; children: React.ReactNode }) {
  const showError = !!error;
  const showValid = !showError && valid === true && (touched === true || dirty === true);
  return (
    <div className="flex flex-col gap-1" data-touched={touched} data-dirty={dirty} data-valid={valid}>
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
      {showError ? (
        <p id={`${id}-error`} className="text-xs text-red-400" role="alert">
          {error}
        </p>
      ) : showValid ? (
        <p id={`${id}-valid`} className="text-xs text-green-400" role="status">
          Looks good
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

const borderClass = (error?: string, valid?: boolean, touched?: boolean, dirty?: boolean) =>
  error
    ? "border-red-500"
    : valid === true && (touched === true || dirty === true)
      ? "border-green-500"
      : "border-gray-600 hover:border-gray-500";

const describedBy = (
  id: string,
  error?: string,
  helperText?: string,
  valid?: boolean,
  touched?: boolean,
  dirty?: boolean,
) =>
  error
    ? `${id}-error`
    : valid === true && (touched === true || dirty === true)
      ? `${id}-valid`
      : helperText
        ? `${id}-helper`
        : undefined;

// ── TextInput ─────────────────────────────────────────────────────────────────

export interface TextInputProps
  extends BaseFieldProps,
    MobileInputProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  /** Semantic input type, e.g. "email", "tel", "url", "password", "search". */
  type?: "text" | "email" | "tel" | "url" | "password" | "search";
}

export function TextInput({
  id,
  label,
  error,
  helperText,
  required,
  disabled,
  value,
  defaultValue,
  onChange,
  ...rest
}: TextInputProps) {
  const {
    isSupported,
    isListening,
    transcript,
    error: voiceError,
    startListening,
    stopListening,
    resetTranscript,
  } = useVoiceInput();

  const isControlled = value !== undefined;
  const currentValue = isControlled ? String(value) : String(defaultValue ?? "");

  const handleVoiceToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      resetTranscript();
      startListening();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange?.(e);
  };

  const combinedError = error ?? voiceError;

  return (
    <FieldWrapper
      id={id}
      label={label}
      error={combinedError}
      helperText={helperText}
      required={required}
    >
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          required={required}
          disabled={disabled}
          value={isControlled ? value : undefined}
          defaultValue={isControlled ? undefined : defaultValue}
          onChange={handleChange}
          aria-required={required}
          aria-describedby={
            combinedError ? `${id}-error` : helperText ? `${id}-helper` : undefined
          }
          aria-invalid={!!combinedError}
          className={`${inputBase} ${borderClass(combinedError)}`}
          {...rest}
        />
        {isSupported && (
          <button
            type="button"
            onClick={handleVoiceToggle}
            disabled={disabled}
            aria-label={isListening ? "Stop voice input" : "Start voice input"}
            aria-pressed={isListening}
            title={isListening ? "Stop voice input" : "Start voice input"}
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 ${
              isListening
                ? "border-red-500 bg-red-600 text-white animate-pulse"
                : "border-gray-600 bg-gray-800 text-gray-300 hover:border-gray-500"
            }`}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Z" />
              <path d="M19 11a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V20H8a1 1 0 1 0 0 2h8a1 1 0 1 0 0-2h-3v-2.08A7 7 0 0 0 19 11Z" />
            </svg>
          </button>
        )}
      </div>
      {isListening && (
        <p className="text-xs text-indigo-400" role="status">
          Listening…{transcript ? ` ${transcript}` : ""}
        </p>
      )}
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

export function NumberInput({
  id,
  label,
  error,
  helperText,
  required,
  disabled,
  touched,
  dirty,
  valid,
  ...rest
}: NumberInputProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      helperText={helperText}
      required={required}
      touched={touched}
      dirty={dirty}
      valid={valid}
    >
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
        aria-describedby={describedBy(id, error, helperText, valid, touched, dirty)}
        aria-invalid={!!error}
        className={`${inputBase} ${borderClass(error, valid, touched, dirty)}`}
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

export function Textarea({
  id,
  label,
  error,
  helperText,
  required,
  disabled,
  touched,
  dirty,
  valid,
  ...rest
}: TextareaProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      helperText={helperText}
      required={required}
      touched={touched}
      dirty={dirty}
      valid={valid}
    >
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
        aria-describedby={describedBy(id, error, helperText, valid, touched, dirty)}
        aria-invalid={!!error}
        className={`${inputBase} min-h-24 resize-y ${borderClass(error, valid, touched, dirty)}`}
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

export function Select({
  id,
  label,
  error,
  helperText,
  required,
  disabled,
  options,
  touched,
  dirty,
  valid,
  ...rest
}: SelectProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      helperText={helperText}
      required={required}
      touched={touched}
      dirty={dirty}
      valid={valid}
    >
      <select
        ref={setRef}
        id={id}
        required={required}
        disabled={disabled}
        aria-required={required}
        aria-describedby={describedBy(id, error, helperText, valid, touched, dirty)}
        aria-invalid={!!error}
        className={`${inputBase} ${borderClass(error, valid, touched, dirty)}`}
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

export function DatePicker({
  id,
  label,
  error,
  helperText,
  required,
  disabled,
  touched,
  dirty,
  valid,
  ...rest
}: DatePickerProps) {
  return (
    <FieldWrapper
      id={id}
      label={label}
      error={error}
      helperText={helperText}
      required={required}
      touched={touched}
      dirty={dirty}
      valid={valid}
    >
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
        aria-describedby={describedBy(id, error, helperText, valid, touched, dirty)}
        aria-invalid={!!error}
        className={`${inputBase} ${borderClass(error, valid, touched, dirty)}`}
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
