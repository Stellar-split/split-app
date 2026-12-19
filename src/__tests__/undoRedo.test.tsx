import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useUndoRedo } from '../hooks/useUndoRedo';

describe('useUndoRedo', () => {
  let hook: ReturnType<typeof renderHook<ReturnType<typeof useUndoRedo>, unknown>>;

  beforeEach(() => {
    hook = renderHook(() => useUndoRedo<number>(0));
  });

  it('initializes with the provided initial state', () => {
    expect(hook.result.current.state).toBe(0);
    expect(hook.result.current.canUndo).toBe(false);
    expect(hook.result.current.canRedo).toBe(false);
  });

  it('tracks actions in history', () => {
    act(() => {
      hook.result.current.set(1);
      hook.result.current.set(2);
    });
    expect(hook.result.current.history).toEqual([0, 1, 2]);
    expect(hook.result.current.state).toBe(2);
  });

  it('undo reverts the most recent action', () => {
    act(() => {
      hook.result.current.set(1);
      hook.result.current.set(2);
    });
    act(() => {
      hook.result.current.undo();
    });
    expect(hook.result.current.state).toBe(1);
    expect(hook.result.current.canUndo).toBe(true);
    expect(hook.result.current.canRedo).toBe(true);
  });

  it('redo reapplies an undone action', () => {
    act(() => {
      hook.result.current.set(1);
      hook.result.current.set(2);
    });
    act(() => {
      hook.result.current.undo();
    });
    act(() => {
      hook.result.current.redo();
    });
    expect(hook.result.current.state).toBe(2);
    expect(hook.result.current.canRedo).toBe(false);
  });

  it('does nothing when undo is called with no history', () => {
    act(() => {
      hook.result.current.undo();
    });
    expect(hook.result.current.state).toBe(0);
  });

  it('does nothing when redo is called with no undone actions', () => {
    act(() => {
      hook.result.current.redo();
    });
    expect(hook.result.current.state).toBe(0);
  });

  it('clears redo stack when a new action is performed after undo', () => {
    act(() => {
      hook.result.current.set(1);
      hook.result.current.set(2);
    });
    act(() => {
      hook.result.current.undo();
    });
    act(() => {
      hook.result.current.set(3);
    });
    expect(hook.result.current.state).toBe(3);
    expect(hook.result.current.canRedo).toBe(false);
  });

  it('enforces the history limit', () => {
    const limited = renderHook(() => useUndoRedo<number>(0, 3));
    act(() => {
      limited.result.current.set(1);
      limited.result.current.set(2);
      limited.result.current.set(3);
      limited.result.current.set(4);
    });
    expect(limited.result.current.history.length).toBeLessThanOrEqual(3);
    expect(limited.result.current.state).toBe(4);
  });
});
