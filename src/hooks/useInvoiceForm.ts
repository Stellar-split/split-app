'use client';

import { useCallback, useMemo, useState } from 'react';
import { useInvoiceMeta } from './useInvoiceMeta';
import { useLineItems } from './useLineItems';
import {
  isValidStellarAddress,
  validateCosignerAddress,
  validateCosignerThreshold,
  validateCosignerList,
  type FieldState,
} from '../lib/formValidation';

export type { LineItem } from './useLineItems';
export { isValidStellarAddress };

export interface CosignerEntry {
  address: string;
  error: string | null;
}

export interface CosignerSection {
  enabled: boolean;
  cosigners: CosignerEntry[];
  threshold: number;
  thresholdError: string | null;
  setEnabled: (enabled: boolean) => void;
  addCosigner: (address?: string) => void;
  removeCosigner: (index: number) => void;
  updateCosigner: (index: number, address: string) => void;
  blurCosigner: (index: number) => void;
  setThreshold: (threshold: number) => void;
  blurThreshold: () => void;
  resetCosigners: () => void;
  validateCosigners: () => boolean;
  cosignerFieldStates: FieldState[];
  thresholdFieldState: FieldState;
  cosignerPayload: {
    cosigners: string[];
    cosignerThreshold: number;
  } | null;
}

const DEFAULT_THRESHOLD = 1;

function createEmptyCosigner(): CosignerEntry {
  return { address: '', error: null };
}

function createFieldState(
  value: string,
  error: string | null,
  touched: boolean,
  dirty: boolean,
): FieldState {
  return {
    value,
    error,
    touched,
    dirty,
    valid: error === null,
  };
}

/**
 * Manages the optional co-signer approval section of the invoice creation form:
 * address list state, threshold state, validation, and the create payload.
 */
export function useCosigners(): CosignerSection {
  const [enabled, setEnabledState] = useState(false);
  const [cosigners, setCosigners] = useState<CosignerEntry[]>([createEmptyCosigner()]);
  const [threshold, setThresholdState] = useState(DEFAULT_THRESHOLD);
  const [thresholdError, setThresholdError] = useState<string | null>(null);
  const [touchedCosigners, setTouchedCosigners] = useState<boolean[]>([false]);
  const [dirtyCosigners, setDirtyCosigners] = useState<boolean[]>([false]);
  const [thresholdTouched, setThresholdTouched] = useState(false);
  const [thresholdDirty, setThresholdDirty] = useState(false);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    if (!next) {
      setCosigners([createEmptyCosigner()]);
      setThresholdState(DEFAULT_THRESHOLD);
      setThresholdError(null);
      setTouchedCosigners([false]);
      setDirtyCosigners([false]);
      setThresholdTouched(false);
      setThresholdDirty(false);
    }
  }, []);

  const addCosigner = useCallback((address?: string) => {
    const value = address ?? '';
    const error = value.trim().length > 0 ? validateCosignerAddress(value) : null;
    setCosigners((prev) => [...prev, { address: value, error }]);
    setTouchedCosigners((prev) => [...prev, false]);
    setDirtyCosigners((prev) => [...prev, value.length > 0]);
  }, []);

  const removeCosigner = useCallback((index: number) => {
    setCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [createEmptyCosigner()];
    });
    setTouchedCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [false];
    });
    setDirtyCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== index);
      return next.length > 0 ? next : [false];
    });
  }, []);

  const updateCosigner = useCallback((index: number, address: string) => {
    setCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = [...prev];
      const trimmed = address.trim();
      const error = trimmed.length === 0 ? null : validateCosignerAddress(trimmed);
      next[index] = { address: trimmed, error };
      return next;
    });
    setDirtyCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = [...prev];
      next[index] = true;
      return next;
    });
  }, []);

  const blurCosigner = useCallback((index: number) => {
    setTouchedCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = [...prev];
      next[index] = true;
      return next;
    });
    setCosigners((prev) => {
      if (index < 0 || index >= prev.length) return prev;
      const next = [...prev];
      const trimmed = next[index].address.trim();
      const error = trimmed.length === 0 ? null : validateCosignerAddress(trimmed);
      next[index] = { ...next[index], error };
      return next;
    });
  }, []);

  const setThreshold = useCallback((next: number) => {
    setThresholdState(next);
    setThresholdDirty(true);
    const filledCount = cosigners.filter((c) => c.address.trim().length > 0).length;
    setThresholdError(
      filledCount > 0 ? validateCosignerThreshold(next, filledCount) : null,
    );
  }, [cosigners]);

  const blurThreshold = useCallback(() => {
    setThresholdTouched(true);
    const filledCount = cosigners.filter((c) => c.address.trim().length > 0).length;
    setThresholdError(
      filledCount > 0 ? validateCosignerThreshold(threshold, filledCount) : null,
    );
  }, [cosigners, threshold]);

  const resetCosigners = useCallback(() => {
    setEnabledState(false);
    setCosigners([createEmptyCosigner()]);
    setThresholdState(DEFAULT_THRESHOLD);
    setThresholdError(null);
    setTouchedCosigners([false]);
    setDirtyCosigners([false]);
    setThresholdTouched(false);
    setThresholdDirty(false);
  }, []);

  const validateCosigners = useCallback((): boolean => {
    if (!enabled) return true;

    const filled = cosigners.map((c) => c.address.trim()).filter((a) => a.length > 0);

    setTouchedCosigners((prev) => prev.map(() => true));
    setThresholdTouched(true);

    if (filled.length === 0) {
      setCosigners((prev) =>
        prev.map((c) => ({ ...c, error: 'At least one co-signer address is required' })),
      );
      return false;
    }

    const listResult = validateCosignerList(filled);
    if (!listResult.valid) {
      setCosigners((prev) =>
        prev.map((c) => {
          const trimmed = c.address.trim();
          if (trimmed.length === 0) {
            return { ...c, error: 'Address is required' };
          }
          const addressError = validateCosignerAddress(trimmed);
          if (addressError) {
            return { ...c, error: addressError };
          }
          if (listResult.error === 'Duplicate co-signer address') {
            return { ...c, error: listResult.error };
          }
          return { ...c, error: null };
        }),
      );
      return false;
    }

    setCosigners((prev) =>
      prev.map((c) => {
        const trimmed = c.address.trim();
        if (trimmed.length === 0) {
          return { ...c, error: 'Address is required' };
        }
        return { ...c, error: validateCosignerAddress(trimmed) };
      }),
    );

    const thresholdValidation = validateCosignerThreshold(threshold, filled.length);
    if (thresholdValidation) {
      setThresholdError(thresholdValidation);
      return false;
    }

    setThresholdError(null);
    return true;
  }, [enabled, cosigners, threshold]);

  const cosignerFieldStates = useMemo<FieldState[]>(
    () =>
      cosigners.map((c, i) =>
        createFieldState(
          c.address,
          c.error,
          touchedCosigners[i] ?? false,
          dirtyCosigners[i] ?? false,
        ),
      ),
    [cosigners, touchedCosigners, dirtyCosigners],
  );

  const thresholdFieldState = useMemo<FieldState>(
    () =>
      createFieldState(
        String(threshold),
        thresholdError,
        thresholdTouched,
        thresholdDirty,
      ),
    [threshold, thresholdError, thresholdTouched, thresholdDirty],
  );

  const cosignerPayload = useMemo(() => {
    if (!enabled) return null;
    const addresses = cosigners
      .map((c) => c.address.trim())
      .filter((a) => a.length > 0 && isValidStellarAddress(a));
    if (addresses.length === 0) return null;
    return {
      cosigners: addresses,
      cosignerThreshold: threshold,
    };
  }, [enabled, cosigners, threshold]);

  return {
    enabled,
    cosigners,
    threshold,
    thresholdError,
    setEnabled,
    addCosigner,
    removeCosigner,
    updateCosigner,
    blurCosigner,
    setThreshold,
    blurThreshold,
    resetCosigners,
    validateCosigners,
    cosignerFieldStates,
    thresholdFieldState,
    cosignerPayload,
  };
}

/**
 * Composes `useInvoiceMeta` (top-level invoice fields + validation) and
 * `useLineItems` (item CRUD, totals, reordering) into the unified API
 * existing callers already depend on. See #635.
 *
 * Also exposes the optional co-signer section (#383) via `cosigners`,
 * `cosignerThreshold`, and the `cosignerSection` helpers.
 */
export function useInvoiceForm() {
  const meta = useInvoiceMeta();
  const lineItems = useLineItems();
  const cosignerSection = useCosigners();

  return {
    ...meta,
    ...lineItems,
    cosignerSection,
    cosigners: cosignerSection.cosigners,
    cosignerThreshold: cosignerSection.threshold,
    cosignersEnabled: cosignerSection.enabled,
    setCosignersEnabled: cosignerSection.setEnabled,
    addCosigner: cosignerSection.addCosigner,
    removeCosigner: cosignerSection.removeCosigner,
    updateCosigner: cosignerSection.updateCosigner,
    blurCosigner: cosignerSection.blurCosigner,
    setCosignerThreshold: cosignerSection.setThreshold,
    blurCosignerThreshold: cosignerSection.blurThreshold,
    resetCosigners: cosignerSection.resetCosigners,
    validateCosigners: cosignerSection.validateCosigners,
    cosignerFieldStates: cosignerSection.cosignerFieldStates,
    thresholdFieldState: cosignerSection.thresholdFieldState,
    cosignerPayload: cosignerSection.cosignerPayload,
  };
}
