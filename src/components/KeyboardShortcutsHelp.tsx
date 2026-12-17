import React, { useEffect, useMemo, useState } from 'react';

export interface ShortcutDefinition {
  id: string;
  label: string;
  description: string;
  defaultKeys: string;
  action: () => void;
}

export type ShortcutBindings = Record<string, string>;

const STORAGE_KEY = 'keyboard-shortcuts-bindings';

function normalizeKeyEvent(event: KeyboardEvent): string {
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('ctrl');
  if (event.metaKey) parts.push('meta');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key.toLowerCase();
  if (!['control', 'meta', 'alt', 'shift'].includes(key)) {
    parts.push(key);
  }
  return parts.join('+');
}

function normalizeBinding(binding: string): string {
  return binding
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .join('+');
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return target.isContentEditable;
}

function loadBindings(shortcuts: ShortcutDefinition[]): ShortcutBindings {
  const defaults: ShortcutBindings = {};
  shortcuts.forEach((shortcut) => {
    defaults[shortcut.id] = normalizeBinding(shortcut.defaultKeys);
  });
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return defaults;
    const parsed = JSON.parse(stored) as ShortcutBindings;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function useKeyboardShortcuts(shortcuts: ShortcutDefinition[]) {
  const [bindings, setBindings] = useState<ShortcutBindings>(() => loadBindings(shortcuts));
  const [helpOpen, setHelpOpen] = useState(false);

  const shortcutMap = useMemo(() => {
    const map = new Map<string, ShortcutDefinition>();
    shortcuts.forEach((shortcut) => {
      const binding = bindings[shortcut.id] ?? normalizeBinding(shortcut.defaultKeys);
      if (binding) map.set(binding, shortcut);
    });
    return map;
  }, [shortcuts, bindings]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === '?' && !isEditableTarget(event.target)) {
        event.preventDefault();
        setHelpOpen((open) => !open);
        return;
      }
      if (event.key === 'Escape' && helpOpen) {
        setHelpOpen(false);
        return;
      }
      if (isEditableTarget(event.target)) return;
      const pressed = normalizeKeyEvent(event);
      const shortcut = shortcutMap.get(pressed);
      if (shortcut) {
        event.preventDefault();
        shortcut.action();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcutMap, helpOpen]);

  const updateBinding = (id: string, binding: string) => {
    const normalized = normalizeBinding(binding);
    setBindings((prev) => {
      const next = { ...prev, [id]: normalized };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  };

  const resetBindings = () => {
    const defaults: ShortcutBindings = {};
    shortcuts.forEach((shortcut) => {
      defaults[shortcut.id] = normalizeBinding(shortcut.defaultKeys);
    });
    setBindings(defaults);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage failures
    }
  };

  return { bindings, updateBinding, resetBindings, helpOpen, setHelpOpen };
}

export interface KeyboardShortcutsHelpProps {
  shortcuts: ShortcutDefinition[];
  bindings: ShortcutBindings;
  open: boolean;
  onClose: () => void;
  onUpdateBinding: (id: string, binding: string) => void;
  onResetBindings: () => void;
}

export const KeyboardShortcutsHelp: React.FC<KeyboardShortcutsHelpProps> = ({
  shortcuts,
  bindings,
  open,
  onClose,
  onUpdateBinding,
  onResetBindings,
}) => {
  if (!open) return null;

  return (
    <div
      className="keyboard-shortcuts-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={onClose}
    >
      <div className="keyboard-shortcuts-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="keyboard-shortcuts-header">
          <h2>Keyboard Shortcuts</h2>
          <button type="button" onClick={onClose} aria-label="Close keyboard shortcuts">
            ×
          </button>
        </div>
        <ul className="keyboard-shortcuts-list">
          {shortcuts.map((shortcut) => (
            <li key={shortcut.id} className="keyboard-shortcuts-item">
              <div>
                <strong>{shortcut.label}</strong>
                <p>{shortcut.description}</p>
              </div>
              <input
                type="text"
                aria-label={`Shortcut for ${shortcut.label}`}
                value={bindings[shortcut.id] ?? normalizeBinding(shortcut.defaultKeys)}
                onChange={(event) => onUpdateBinding(shortcut.id, event.target.value)}
              />
            </li>
          ))}
        </ul>
        <div className="keyboard-shortcuts-footer">
          <button type="button" onClick={onResetBindings}>
            Reset to defaults
          </button>
        </div>
      </div>
    </div>
  );
};

export default KeyboardShortcutsHelp;
