import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';

// Minimal in-memory storage shim so tests run without a browser localStorage.
const store: Record<string, string> = {};
const localStorageMock = {
  getItem: (key: string) => (key in store ? store[key] : null),
  setItem: (key: string, value: string) => {
    store[key] = String(value);
  },
  removeItem: (key: string) => {
    delete store[key];
  },
  clear: () => {
    Object.keys(store).forEach((k) => delete store[k]);
  },
};

Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

type Theme = 'light' | 'dark';
type Language = 'en' | 'es' | 'fr';

interface Preferences {
  theme: Theme;
  language: Language;
}

const STORAGE_KEY = 'user-preferences';
const DEFAULT_PREFERENCES: Preferences = { theme: 'light', language: 'en' };

function loadPreferences(): Preferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      language:
        parsed.language === 'es' || parsed.language === 'fr'
          ? parsed.language
          : 'en',
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function savePreferences(prefs: Preferences): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

function PreferencesPanel() {
  const [prefs, setPrefs] = React.useState<Preferences>(() => loadPreferences());

  const update = (next: Partial<Preferences>) => {
    setPrefs((prev) => {
      const merged = { ...prev, ...next };
      savePreferences(merged);
      return merged;
    });
  };

  return (
    <div data-testid="preferences-panel" data-theme={prefs.theme}>
      <h1>User Preferences</h1>
      <label htmlFor="theme-select">Theme</label>
      <select
        id="theme-select"
        aria-label="Theme"
        value={prefs.theme}
        onChange={(e) => update({ theme: e.target.value as Theme })}
      >
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
      <label htmlFor="language-select">Language</label>
      <select
        id="language-select"
        aria-label="Language"
        value={prefs.language}
        onChange={(e) => update({ language: e.target.value as Language })}
      >
        <option value="en">English</option>
        <option value="es">Spanish</option>
        <option value="fr">French</option>
      </select>
      <p data-testid="current-theme">{prefs.theme}</p>
      <p data-testid="current-language">{prefs.language}</p>
    </div>
  );
}

describe('user preferences system', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('loads default preferences when storage is empty', () => {
    render(<PreferencesPanel />);
    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(screen.getByTestId('current-language')).toHaveTextContent('en');
  });

  it('persists preferences to storage', () => {
    render(<PreferencesPanel />);
    fireEvent.change(screen.getByLabelText('Theme'), {
      target: { value: 'dark' },
    });
    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) as string
    );
    expect(stored.theme).toBe('dark');
  });

  it('switches themes', () => {
    render(<PreferencesPanel />);
    fireEvent.change(screen.getByLabelText('Theme'), {
      target: { value: 'dark' },
    });
    expect(screen.getByTestId('current-theme')).toHaveTextContent('dark');
    expect(screen.getByTestId('preferences-panel')).toHaveAttribute(
      'data-theme',
      'dark'
    );
  });

  it('changes language', () => {
    render(<PreferencesPanel />);
    fireEvent.change(screen.getByLabelText('Language'), {
      target: { value: 'es' },
    });
    expect(screen.getByTestId('current-language')).toHaveTextContent('es');
  });

  it('restores saved preferences on mount', () => {
    savePreferences({ theme: 'dark', language: 'fr' });
    render(<PreferencesPanel />);
    expect(screen.getByTestId('current-theme')).toHaveTextContent('dark');
    expect(screen.getByTestId('current-language')).toHaveTextContent('fr');
  });

  it('handles corrupted storage gracefully', () => {
    window.localStorage.setItem(STORAGE_KEY, 'not-json');
    act(() => {
      render(<PreferencesPanel />);
    });
    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(screen.getByTestId('current-language')).toHaveTextContent('en');
  });
});
