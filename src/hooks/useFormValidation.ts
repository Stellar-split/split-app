import { useCallback, useMemo, useRef, useState } from 'react';
import {
  validateField,
  validateForm,
  type ValidationRule,
  type ValidationRules,
  type ValidationResult,
} from '../lib/formValidation';

export interface FieldState<T = string> {
  value: T;
  touched: boolean;
  dirty: boolean;
  error: string | null;
  valid: boolean;
}

export type FormFieldStates<T extends Record<string, unknown>> = {
  [K in keyof T]: FieldState<T[K]>;
};

export type FormErrors<T extends Record<string, unknown>> = {
  [K in keyof T]?: string | null;
};

export interface UseFormValidationOptions<T extends Record<string, unknown>> {
  initialValues: T;
  rules?: ValidationRules<T>;
  validateOnChange?: boolean;
  validateOnBlur?: boolean;
}

export interface UseFormValidationReturn<T extends Record<string, unknown>> {
  values: T;
  fields: FormFieldStates<T>;
  errors: FormErrors<T>;
  isValid: boolean;
  isDirty: boolean;
  setValue: <K extends keyof T>(name: K, value: T[K]) => void;
  handleBlur: <K extends keyof T>(name: K) => void;
  validateAll: () => boolean;
  reset: (nextValues?: Partial<T>) => void;
  setFieldError: <K extends keyof T>(name: K, error: string | null) => void;
  getFieldProps: <K extends keyof T>(
    name: K
  ) => {
    name: K;
    value: T[K];
    onChange: (value: T[K]) => void;
    onBlur: () => void;
    error: string | null;
    touched: boolean;
    dirty: boolean;
    valid: boolean;
  };
}

function normalizeRules<T extends Record<string, unknown>>(
  rules: ValidationRules<T> | undefined,
  name: keyof T
): ValidationRule<T[keyof T]>[] {
  if (!rules) return [];
  const rule = (rules as Record<string, unknown>)[name as string];
  if (!rule) return [];
  return Array.isArray(rule)
    ? (rule as ValidationRule<T[keyof T]>[])
    : [rule as ValidationRule<T[keyof T]>];
}

function extractError(result: ValidationResult | string | null | undefined): string | null {
  if (result == null) return null;
  if (typeof result === 'string') return result.length > 0 ? result : null;
  if (typeof result === 'object') {
    const r = result as ValidationResult;
    if (r.valid === false || r.error) {
      return r.error ?? (r.valid === false ? 'Invalid value' : null);
    }
    return null;
  }
  return null;
}

function runFieldValidation<T extends Record<string, unknown>>(
  name: keyof T,
  value: T[keyof T],
  rules: ValidationRules<T> | undefined,
  allValues: T
): string | null {
  const fieldRules = normalizeRules(rules, name);
  if (fieldRules.length === 0) return null;

  try {
    const result = validateField(value, fieldRules, allValues);
    return extractError(result);
  } catch {
    // Fallback: evaluate rules manually if validateField signature differs.
    for (const rule of fieldRules) {
      const maybeFn = rule as unknown as (
        v: T[keyof T],
        values: T
      ) => string | boolean | null | undefined;
      if (typeof maybeFn === 'function') {
        const res = maybeFn(value, allValues);
        if (typeof res === 'string' && res.length > 0) return res;
        if (res === false) return 'Invalid value';
        continue;
      }
      const ruleObj = rule as unknown as {
        validate?: (v: T[keyof T], values: T) => string | boolean | null | undefined;
        test?: (v: T[keyof T], values: T) => string | boolean | null | undefined;
        message?: string;
      };
      const fn = ruleObj.validate ?? ruleObj.test;
      if (typeof fn === 'function') {
        const res = fn(value, allValues);
        if (typeof res === 'string' && res.length > 0) return res;
        if (res === false) return ruleObj.message ?? 'Invalid value';
      }
    }
  }
  return null;
}

export function useFormValidation<T extends Record<string, unknown>>(
  options: UseFormValidationOptions<T>
): UseFormValidationReturn<T> {
  const {
    initialValues,
    rules,
    validateOnChange = true,
    validateOnBlur = true,
  } = options;

  const initialRef = useRef<T>(initialValues);
  const [values, setValues] = useState<T>(initialValues);
  const [touchedMap, setTouchedMap] = useState<Record<string, boolean>>({});
  const [dirtyMap, setDirtyMap] = useState<Record<string, boolean>>({});
  const [errorMap, setErrorMap] = useState<Record<string, string | null>>({});

  const computeError = useCallback(
    (name: keyof T, value: T[keyof T], allValues: T): string | null =>
      runFieldValidation(name, value, rules, allValues),
    [rules]
  );

  const setValue = useCallback(
    <K extends keyof T>(name: K, value: T[K]) => {
      setValues((prev) => {
        const next = { ...prev, [name]: value } as T;
        setDirtyMap((d) => ({
          ...d,
          [name as string]: value !== initialRef.current[name],
        }));
        if (validateOnChange) {
          const err = computeError(name, value, next);
          setErrorMap((e) => ({ ...e, [name as string]: err }));
        }
        return next;
      });
    },
    [computeError, validateOnChange]
  );

  const handleBlur = useCallback(
    <K extends keyof T>(name: K) => {
      setTouchedMap((t) => ({ ...t, [name as string]: true }));
      if (validateOnBlur) {
        setValues((prev) => {
          const err = computeError(name, prev[name], prev);
          setErrorMap((e) => ({ ...e, [name as string]: err }));
          return prev;
        });
      }
    },
    [computeError, validateOnBlur]
  );

  const validateAll = useCallback((): boolean => {
    const nextErrors: Record<string, string | null> = {};
    let allValid = true;

    const keys = new Set<string>([
      ...Object.keys(values),
      ...(rules ? Object.keys(rules as Record<string, unknown>) : []),
    ]);

    for (const key of keys) {
      const k = key as keyof T;
      const err = computeError(k, values[k], values);
      nextErrors[key] = err;
      if (err) allValid = false;
    }

    // If a form-level validateForm helper is available, use it as a cross-check.
    if (rules) {
      try {
        const formResult = validateForm(values, rules);
        const formErrors = extractFormErrors(formResult);
        if (formErrors) {
          for (const [key, err] of Object.entries(formErrors)) {
            if (err) {
              nextErrors[key] = err;
              allValid = false;
            }
          }
        }
      } catch {
        // Ignore if validateForm has a different signature; per-field results stand.
      }
    }

    setErrorMap(nextErrors);
    setTouchedMap((prev) => {
      const next: Record<string, boolean> = { ...prev };
      for (const key of keys) next[key] = true;
      return next;
    });

    return allValid;
  }, [computeError, rules, values]);

  const reset = useCallback(
    (nextValues?: Partial<T>) => {
      const merged = { ...initialRef.current, ...(nextValues ?? {}) } as T;
      initialRef.current = merged;
      setValues(merged);
      setTouchedMap({});
      setDirtyMap({});
      setErrorMap({});
    },
    []
  );

  const setFieldError = useCallback(<K extends keyof T>(name: K, error: string | null) => {
    setErrorMap((e) => ({ ...e, [name as string]: error }));
  }, []);

  const fields = useMemo(() => {
    const result: Record<string, FieldState<unknown>> = {};
    const keys = new Set<string>([
      ...Object.keys(values),
      ...(rules ? Object.keys(rules as Record<string, unknown>) : []),
    ]);
    for (const key of keys) {
      const k = key as keyof T;
      const error = errorMap[key] ?? null;
      result[key] = {
        value: values[k],
        touched: Boolean(touchedMap[key]),
        dirty: Boolean(dirtyMap[key]),
        error,
        valid: error === null,
      };
    }
    return result as FormFieldStates<T>;
  }, [dirtyMap, errorMap, rules, touchedMap, values]);

  const errors = useMemo(() => {
    const result: Record<string, string | null> = {};
    for (const [key, err] of Object.entries(errorMap)) {
      if (err) result[key] = err;
    }
    return result as FormErrors<T>;
  }, [errorMap]);

  const isValid = useMemo(() => {
    const keys = new Set<string>([
      ...Object.keys(values),
      ...(rules ? Object.keys(rules as Record<string, unknown>) : []),
    ]);
    for (const key of keys) {
      const k = key as keyof T;
      const err = errorMap[key] ?? computeError(k, values[k], values);
      if (err) return false;
    }
    return true;
  }, [computeError, errorMap, rules, values]);

  const isDirty = useMemo(
    () => Object.values(dirtyMap).some(Boolean),
    [dirtyMap]
  );

  const getFieldProps = useCallback(
    <K extends keyof T>(name: K) => {
      const field = fields[name] as FieldState<T[K]> | undefined;
      return {
        name,
        value: (field?.value ?? values[name]) as T[K],
        onChange: (value: T[K]) => setValue(name, value),
        onBlur: () => handleBlur(name),
        error: field?.error ?? null,
        touched: field?.touched ?? false,
        dirty: field?.dirty ?? false,
        valid: field?.valid ?? true,
      };
    },
    [fields, handleBlur, setValue, values]
  );

  return {
    values,
    fields,
    errors,
    isValid,
    isDirty,
    setValue,
    handleBlur,
    validateAll,
    reset,
    setFieldError,
    getFieldProps,
  };
}

function extractFormErrors(
  result: unknown
): Record<string, string | null> | null {
  if (!result || typeof result !== 'object') return null;
  const r = result as Record<string, unknown>;
  if (r.errors && typeof r.errors === 'object') {
    return r.errors as Record<string, string | null>;
  }
  if (r.valid === false || r.valid === true) {
    const out: Record<string, string | null> = {};
    for (const [key, value] of Object.entries(r)) {
      if (key === 'valid') continue;
      if (typeof value === 'string') out[key] = value;
      else if (value === false) out[key] = 'Invalid value';
    }
    return out;
  }
  return null;
}

export default useFormValidation;