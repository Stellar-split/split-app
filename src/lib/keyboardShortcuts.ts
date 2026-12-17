export type ShortcutAction =
  | 'newNote'
  | 'save'
  | 'search'
  | 'toggleSidebar'
  | 'showHelp'
  | 'closeModal';

export interface ShortcutDefinition {
  action: ShortcutAction;
  label: string;
  description: string;
  defaultKeys: string;
  category: 'general' | 'navigation' | 'editing';
}

export interface ShortcutBinding {
  action: ShortcutAction;
  keys: string;
}

export const SHORTCUT_DEFINITIONS: ShortcutDefinition[] = [
  {
    action: 'newNote',
    label: 'New note',
    description: 'Create a new note',
    defaultKeys: 'mod+n',
    category: 'general',
  },
  {
    action: 'save',
    label: 'Save',
    description: 'Save the current note',
    defaultKeys: 'mod+s',
    category: 'editing',
  },
  {
    action: 'search',
    label: 'Search',
    description: 'Open search',
    defaultKeys: 'mod+k',
    category: 'navigation',
  },
  {
    action: 'toggleSidebar',
    label: 'Toggle sidebar',
    description: 'Show or hide the sidebar',
    defaultKeys: 'mod+b',
    category: 'navigation',
  },
  {
    action: 'showHelp',
    label: 'Keyboard shortcuts',
    description: 'Show this help overlay',
    defaultKeys: '?',
    category: 'general',
  },
  {
    action: 'closeModal',
    label: 'Close',
    description: 'Close the active modal or overlay',
    defaultKeys: 'escape',
    category: 'general',
  },
];

const STORAGE_KEY = 'keyboard-shortcuts-bindings';

export function getDefaultBindings(): ShortcutBinding[] {
  return SHORTCUT_DEFINITIONS.map((def) => ({
    action: def.action,
    keys: def.defaultKeys,
  }));
}

export function loadBindings(): ShortcutBinding[] {
  const defaults = getDefaultBindings();
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ShortcutBinding>[];
    if (!Array.isArray(parsed)) return defaults;
    const byAction = new Map<string, string>();
    for (const entry of parsed) {
      if (entry && typeof entry.action === 'string' && typeof entry.keys === 'string') {
        byAction.set(entry.action, entry.keys);
      }
    }
    return defaults.map((binding) => ({
      action: binding.action,
      keys: byAction.get(binding.action) ?? binding.keys,
    }));
  } catch {
    return defaults;
  }
}

export function saveBindings(bindings: ShortcutBinding[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // Ignore storage failures (e.g. private mode or quota exceeded).
  }
}

export function normalizeKeyEvent(event: KeyboardEvent): string {
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('mod');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');

  let key = event.key;
  if (key === ' ') {
    key = 'space';
  } else if (key.length === 1) {
    key = key.toLowerCase();
  } else {
    key = key.toLowerCase();
  }

  // Avoid duplicating modifier keys themselves as the main key.
  if (key === 'control' || key === 'meta' || key === 'alt' || key === 'shift') {
    return '';
  }

  parts.push(key);
  return parts.join('+');
}

export function normalizeBinding(keys: string): string {
  return keys
    .split('+')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
    .join('+');
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return false;
}

export interface KeyboardHandlerOptions {
  bindings?: ShortcutBinding[];
  onAction: (action: ShortcutAction) => void;
  allowInInputs?: ShortcutAction[];
}

export function createKeyboardHandler(options: KeyboardHandlerOptions) {
  const bindings = options.bindings ?? loadBindings();
  const allowInInputs = new Set<ShortcutAction>(
    options.allowInInputs ?? ['save', 'closeModal', 'showHelp']
  );

  const lookup = new Map<string, ShortcutAction>();
  for (const binding of bindings) {
    lookup.set(normalizeBinding(binding.keys), binding.action);
  }

  return (event: KeyboardEvent): void => {
    const combo = normalizeKeyEvent(event);
    if (!combo) return;

    const action = lookup.get(combo);
    if (!action) return;

    if (isEditableTarget(event.target) && !allowInInputs.has(action)) {
      return;
    }

    event.preventDefault();
    options.onAction(action);
  };
}

export function getShortcutLabel(action: ShortcutAction, bindings?: ShortcutBinding[]): string {
  const list = bindings ?? loadBindings();
  const binding = list.find((b) => b.action === action);
  const keys = binding?.keys ?? SHORTCUT_DEFINITIONS.find((d) => d.action === action)?.defaultKeys ?? '';
  return formatKeys(keys);
}

export function formatKeys(keys: string): string {
  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
  return keys
    .split('+')
    .map((part) => {
      const p = part.trim().toLowerCase();
      if (p === 'mod') return isMac ? '⌘' : 'Ctrl';
      if (p === 'alt') return isMac ? '⌥' : 'Alt';
      if (p === 'shift') return isMac ? '⇧' : 'Shift';
      if (p === 'escape') return 'Esc';
      if (p === 'space') return 'Space';
      if (p.length === 1) return p.toUpperCase();
      return p.charAt(0).toUpperCase() + p.slice(1);
    })
    .join(isMac ? '' : '+');
}

export interface HelpOverlayItem {
  action: ShortcutAction;
  label: string;
  description: string;
  keys: string;
  category: ShortcutDefinition['category'];
}

export function getHelpOverlayItems(bindings?: ShortcutBinding[]): HelpOverlayItem[] {
  const list = bindings ?? loadBindings();
  return SHORTCUT_DEFINITIONS.map((def) => {
    const binding = list.find((b) => b.action === def.action);
    return {
      action: def.action,
      label: def.label,
      description: def.description,
      keys: formatKeys(binding?.keys ?? def.defaultKeys),
      category: def.category,
    };
  });
}
