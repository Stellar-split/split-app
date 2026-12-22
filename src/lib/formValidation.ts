export type ValidationRule<T = unknown> =
  | { type: 'required'; message?: string }
  | { type: 'minLength'; value: number; message?: string }
  | { type: 'maxLength'; value: number; message?: string }
  | { type: 'pattern'; value: RegExp; message?: string }
  | { type: 'email'; message?: string }
  | { type: 'min'; value: number; message?: string }
  | { type: 'max'; value: number; message?: string }
  | { type: 'custom'; validate: (value: T, values?: Record<string, unknown>) => boolean | string; message?: string };

export interface FieldState {
  value: unknown;
  touched: boolean;
  dirty: boolean;
  valid: boolean;
  error: string | null;
}

export interface ValidationResult {
  valid: boolean;
  error: string | null;
}

export interface FormValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  fieldResults: Record<string, ValidationResult>;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function evaluateRule<T>(
  rule: ValidationRule<T>,
  value: unknown,
  values?: Record<string, unknown>,
): string | null {
  switch (rule.type) {
    case 'required': {
      if (isEmpty(value)) {
        return rule.message ?? 'This field is required.';
      }
      return null;
    }
    case 'minLength': {
      if (isEmpty(value)) return null;
      const str = String(value);
      if (str.length < rule.value) {
        return rule.message ?? `Must be at least ${rule.value} characters long.`;
      }
      return null;
    }
    case 'maxLength': {
      if (isEmpty(value)) return null;
      const str = String(value);
      if (str.length > rule.value) {
        return rule.message ?? `Must be at most ${rule.value} characters long.`;
      }
      return null;
    }
    case 'pattern': {
      if (isEmpty(value)) return null;
      const str = String(value);
      if (!rule.value.test(str)) {
        return rule.message ?? 'Value does not match the required format.';
      }
      return null;
    }
    case 'email': {
      if (isEmpty(value)) return null;
      const str = String(value).trim();
      if (!EMAIL_PATTERN.test(str)) {
        return rule.message ?? 'Please enter a valid email address.';
      }
      return null;
    }
    case 'min': {
      if (isEmpty(value)) return null;
      const num = typeof value === 'number' ? value : Number(value);
      if (Number.isNaN(num) || num < rule.value) {
        return rule.message ?? `Must be at least ${rule.value}.`;
      }
      return null;
    }
    case 'max': {
      if (isEmpty(value)) return null;
      const num = typeof value === 'number' ? value : Number(value);
      if (Number.isNaN(num) || num > rule.value) {
        return rule.message ?? `Must be at most ${rule.value}.`;
      }
      return null;
    }
    case 'custom': {
      const result = rule.validate(value as T, values);
      if (result === true) return null;
      if (typeof result === 'string') return result;
      return rule.message ?? 'This field is invalid.';
    }
    default:
      return null;
  }
}

export function validateField<T = unknown>(
  value: unknown,
  rules: ValidationRule<T>[] = [],
  values?: Record<string, unknown>,
): ValidationResult {
  for (const rule of rules) {
    const error = evaluateRule(rule, value, values);
    if (error) {
      return { valid: false, error };
    }
  }
  return { valid: true, error: null };
}

export function validateForm<T = unknown>(
  values: Record<string, unknown>,
  rulesByField: Record<string, ValidationRule<T>[]>,
): FormValidationResult {
  const errors: Record<string, string> = {};
  const fieldResults: Record<string, ValidationResult> = {};

  for (const [field, rules] of Object.entries(rulesByField)) {
    const result = validateField(values[field], rules, values);
    fieldResults[field] = result;
    if (!result.valid && result.error) {
      errors[field] = result.error;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    fieldResults,
  };
}

export function createFieldState(value: unknown = ''): FieldState {
  return {
    value,
    touched: false,
    dirty: false,
    valid: true,
    error: null,
  };
}

export function updateFieldState<T = unknown>(
  state: FieldState,
  value: unknown,
  rules: ValidationRule<T>[] = [],
  values?: Record<string, unknown>,
): FieldState {
  const result = validateField(value, rules, values);
  return {
    ...state,
    value,
    dirty: state.dirty || value !== state.value,
    valid: result.valid,
    error: result.error,
  };
}

export function touchFieldState(state: FieldState): FieldState {
  return {
    ...state,
    touched: true,
  };
}

export function validateFieldState<T = unknown>(
  state: FieldState,
  rules: ValidationRule<T>[] = [],
  values?: Record<string, unknown>,
): FieldState {
  const result = validateField(state.value, rules, values);
  return {
    ...state,
    valid: result.valid,
    error: result.error,
  };
}

export function shouldShowError(state: FieldState): boolean {
  return state.touched && !state.valid && state.error !== null;
}