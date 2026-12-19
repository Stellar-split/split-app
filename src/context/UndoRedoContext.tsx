import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

export interface UndoRedoAction {
  id: string;
  label: string;
  undo: () => void;
  redo: () => void;
  timestamp: number;
}

export interface UndoRedoContextValue {
  history: UndoRedoAction[];
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  pushAction: (action: Omit<UndoRedoAction, 'id' | 'timestamp'>) => void;
  clearHistory: () => void;
  historyLimit: number;
}

export const DEFAULT_HISTORY_LIMIT = 50;

const UndoRedoContext = createContext<UndoRedoContextValue | undefined>(undefined);

export interface UndoRedoProviderProps {
  children: React.ReactNode;
  historyLimit?: number;
}

export const UndoRedoProvider: React.FC<UndoRedoProviderProps> = ({
  children,
  historyLimit = DEFAULT_HISTORY_LIMIT,
}) => {
  const [history, setHistory] = useState<UndoRedoAction[]>([]);
  const [pointer, setPointer] = useState<number>(0);
  const idCounter = useRef(0);

  const pushAction = useCallback(
    (action: Omit<UndoRedoAction, 'id' | 'timestamp'>) => {
      setHistory((prev) => {
        const next = prev.slice(0, pointer);
        const entry: UndoRedoAction = {
          ...action,
          id: `action-${++idCounter.current}`,
          timestamp: Date.now(),
        };
        next.push(entry);
        const trimmed =
          next.length > historyLimit ? next.slice(next.length - historyLimit) : next;
        setPointer(trimmed.length);
        return trimmed;
      });
    },
    [pointer, historyLimit]
  );

  const undo = useCallback(() => {
    if (pointer <= 0) return;
    const action = history[pointer - 1];
    if (!action) return;
    action.undo();
    setPointer(pointer - 1);
  }, [history, pointer]);

  const redo = useCallback(() => {
    if (pointer >= history.length) return;
    const action = history[pointer];
    if (!action) return;
    action.redo();
    setPointer(pointer + 1);
  }, [history, pointer]);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setPointer(0);
  }, []);

  const value = useMemo<UndoRedoContextValue>(
    () => ({
      history,
      canUndo: pointer > 0,
      canRedo: pointer < history.length,
      undo,
      redo,
      pushAction,
      clearHistory,
      historyLimit,
    }),
    [history, pointer, undo, redo, pushAction, clearHistory, historyLimit]
  );

  return <UndoRedoContext.Provider value={value}>{children}</UndoRedoContext.Provider>;
};

export const useUndoRedo = (): UndoRedoContextValue => {
  const context = useContext(UndoRedoContext);
  if (!context) {
    throw new Error('useUndoRedo must be used within an UndoRedoProvider');
  }
  return context;
};

export default UndoRedoContext;
