import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  SHORTCUT_DEFINITIONS,
  eventToBinding,
  findMatchingAction,
  getDefaultBindings,
  isEditableTarget,
} from '../utils/keyboardShortcuts';
import {
  KeyboardShortcutsProvider,
  useKeyboardShortcuts,
} from '../components/KeyboardShortcutsProvider';

describe('keyboard shortcuts', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defines a centralized set of shortcuts', () => {
    expect(SHORTCUT_DEFINITIONS.length).toBeGreaterThan(0);
    const ids = SHORTCUT_DEFINITIONS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('converts keyboard events to bindings', () => {
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true });
    expect(eventToBinding(event)).toBe('mod+s');
  });

  it('matches actions against bindings', () => {
    const handler = jest.fn();
    const event = new KeyboardEvent('keydown', { key: 'n' });
    const action = findMatchingAction(event, getDefaultBindings(), [
      { id: 'new', handler },
    ]);
    expect(action?.id).toBe('new');
  });

  it('ignores editable targets', () => {
    const input = document.createElement('input');
    expect(isEditableTarget(input)).toBe(true);
    const div = document.createElement('div');
    expect(isEditableTarget(div)).toBe(false);
  });

  it('triggers actions on keydown', () => {
    const handler = jest.fn();
    render(
      <KeyboardShortcutsProvider actions={[{ id: 'new', handler }]}>
        <div>content</div>
      </KeyboardShortcutsProvider>,
    );
    fireEvent.keyDown(window, { key: 'n' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('allows customizing shortcut bindings', () => {
    function Customizer() {
      const { bindings, setBinding } = useKeyboardShortcuts();
      return (
        <div>
          <span data-testid="binding">{bindings.new}</span>
          <button type="button" onClick={() => setBinding('new', 'mod+n')}>
            change
          </button>
        </div>
      );
    }
    render(
      <KeyboardShortcutsProvider actions={[]}>
        <Customizer />
      </KeyboardShortcutsProvider>,
    );
    fireEvent.click(screen.getByText('change'));
    expect(screen.getByTestId('binding').textContent).toBe('mod+n');
  });

  it('shows the help overlay with available shortcuts', () => {
    function Opener() {
      const { setHelpOpen } = useKeyboardShortcuts();
      return (
        <button type="button" onClick={() => setHelpOpen(true)}>
          open help
        </button>
      );
    }
    render(
      <KeyboardShortcutsProvider actions={[]}>
        <Opener />
      </KeyboardShortcutsProvider>,
    );
    fireEvent.click(screen.getByText('open help'));
    expect(screen.getByRole('dialog', { name: /keyboard shortcuts/i })).toBeTruthy();
  });
});
