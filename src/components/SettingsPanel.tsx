import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';

export type Language = 'en' | 'es' | 'fr' | 'de' | 'ja' | 'zh';

export interface UserPreferences {
  theme: Theme;
  language: Language;
  notifications: boolean;
  autoSave: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  language: 'en',
  notifications: true,
  autoSave: true,
};

const STORAGE_KEY = 'user-preferences';

export const THEMES: Theme[] = ['light', 'dark', 'system'];

export const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ja', label: '日本語' },
  { code: 'zh', label: '中文' },
];

export function loadPreferences(): UserPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      theme: THEMES.includes(parsed.theme as Theme) ? (parsed.theme as Theme) : DEFAULT_PREFERENCES.theme,
      language: LANGUAGES.some((l) => l.code === parsed.language)
        ? (parsed.language as Language)
        : DEFAULT_PREFERENCES.language,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: UserPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage failures (e.g. quota exceeded or private mode).
  }
}

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const resolved =
    theme === 'system'
      ? window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme;
  document.documentElement.setAttribute('data-theme', resolved);
}

interface PreferencesContextValue {
  preferences: UserPreferences;
  updatePreferences: (updates: Partial<UserPreferences>) => void;
  setTheme: (theme: Theme) => void;
  setLanguage: (language: Language) => void;
  resetPreferences: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());

  useEffect(() => {
    savePreferences(preferences);
    applyTheme(preferences.theme);
  }, [preferences]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      updatePreferences: (updates) => setPreferences((prev) => ({ ...prev, ...updates })),
      setTheme: (theme) => setPreferences((prev) => ({ ...prev, theme })),
      setLanguage: (language) => setPreferences((prev) => ({ ...prev, language })),
      resetPreferences: () => setPreferences({ ...DEFAULT_PREFERENCES }),
    }),
    [preferences]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within a PreferencesProvider');
  }
  return ctx;
}

export interface SettingsPanelProps {
  className?: string;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({ className }) => {
  const { preferences, updatePreferences, setTheme, setLanguage, resetPreferences } = usePreferences();

  return (
    <div className={className} data-testid="settings-panel">
      <h2>Settings</h2>

      <section>
        <label htmlFor="theme-select">Theme</label>
        <select
          id="theme-select"
          data-testid="theme-select"
          value={preferences.theme}
          onChange={(e) => setTheme(e.target.value as Theme)}
        >
          {THEMES.map((theme) => (
            <option key={theme} value={theme}>
              {theme.charAt(0).toUpperCase() + theme.slice(1)}
            </option>
          ))}
        </select>
      </section>

      <section>
        <label htmlFor="language-select">Language</label>
        <select
          id="language-select"
          data-testid="language-select"
          value={preferences.language}
          onChange={(e) => setLanguage(e.target.value as Language)}
        >
          {LANGUAGES.map(({ code, label }) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </section>

      <section>
        <label>
          <input
            type="checkbox"
            data-testid="notifications-toggle"
            checked={preferences.notifications}
            onChange={(e) => updatePreferences({ notifications: e.target.checked })}
          />
          Notifications
        </label>
      </section>

      <section>
        <label>
          <input
            type="checkbox"
            data-testid="autosave-toggle"
            checked={preferences.autoSave}
            onChange={(e) => updatePreferences({ autoSave: e.target.checked })}
          />
          Auto-save
        </label>
      </section>

      <button type="button" data-testid="reset-preferences" onClick={resetPreferences}>
        Reset to defaults
      </button>
    </div>
  );
};

export default SettingsPanel;
