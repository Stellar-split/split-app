import { useCallback, useRef, useState } from 'react';

export interface UndoRedoOptions {
  /** Maximum number of actions kept in history. Defaults to 50. */
  limit?: number;
}

export interface UndoRedoState<T> {
  past: T[];
  present: T;
  future: T[];
}

export interface UndoRedoResult<T> {
  state: T;
  canUndo: boolean;
  canRedo: boolean;
  historyLength: number;
  set: (next: T | ((prev: T) => T)) => void;
  undo: () => void;
  redo: () => void;
  reset: (next?: T) => void;
}

/**
 * Track user actions with bounded undo/redo history.
 */
export function useUndoRedo<T>(initialState: T, options: UndoRedoOptions = {}): UndoRedoResult<T> {
  const limit = Math.max(1, options.limit ?? 50);

  const [history, setHistory] = useState<UndoRedoState<T>>({
    past: [],
    present: initialState,
    future: [],
  });

  // Keep a ref in sync so callbacks always read the latest history.
  const historyRef = useRef(history);
  historyRef.current = history;

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setHistory((current) => {
        const value =
          typeof next === 'function' ? (next as (prev: T) => T)(current.present) : next;
        if (Object.is(value, current.present)) {
          return current;
        }
        const past = [...current.past, current.present];
        if (past.length > limit) {
          past.splice(0, past.length - limit);
        }
        return { past, present: value, future: [] };
      });
    },
    [limit],
  );

  const undo = useCallback(() => {
    setHistory((current) => {
      if (current.past.length === 0) {
        return current;
      }
      const previous = current.past[current.past.length - 1];
      const past = current.past.slice(0, -1);
      const future = [current.present, ...current.future];
      if (future.length > limit) {
        future.length = limit;
      }
      return { past, present: previous, future };
    });
  }, [limit]);

  const redo = useCallback(() => {
    setHistory((current) => {
      if (current.future.length === 0) {
        return current;
      }
      const next = current.future[0];
      const future = current.future.slice(1);
      const past = [...current.past, current.present];
      if (past.length > limit) {
        past.splice(0, past.length - limit);
      }
      return { past, present: next, future };
    });
  }, [limit]);

  const reset = useCallback((next?: T) => {
    setHistory((current) => ({
      past: [],
      present: next === undefined ? current.present : next,
      future: [],
    }));
  }, []);

  return {
    state: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    historyLength: history.past.length + history.future.length,
    set,
    undo,
    redo,
    reset,
  };
}

export default useUndoRedo;
