import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'light' | 'dark' | 'system';

export type Language = 'en' | 'es' | 'fr' | 'de' | 'ja' | 'zh';

export interface UserPreferences {
  theme: Theme;
  language: Language;
  notifications: boolean;
  autoSave: boolean;
  fontSize: 'small' | 'medium' | 'large';
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  language: 'en',
  notifications: true,
  autoSave: true,
  fontSize: 'medium',
};

export const PREFERENCES_STORAGE_KEY = 'user-preferences';

export const SUPPORTED_THEMES: Theme[] = ['light', 'dark', 'system'];
export const SUPPORTED_LANGUAGES: Language[] = ['en', 'es', 'fr', 'de', 'ja', 'zh'];

export interface UserPreferencesContextValue {
  preferences: UserPreferences;
  theme: Theme;
  language: Language;
  setTheme: (theme: Theme) => void;
  setLanguage: (language: Language) => void;
  updatePreferences: (updates: Partial<UserPreferences>) => void;
  resetPreferences: () => void;
}

const UserPreferencesContext = createContext<UserPreferencesContextValue | undefined>(undefined);

function isValidTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (SUPPORTED_THEMES as string[]).includes(value);
}

function isValidLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (SUPPORTED_LANGUAGES as string[]).includes(value);
}

export function loadPreferences(): UserPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_PREFERENCES };
    }
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      theme: isValidTheme(parsed.theme) ? parsed.theme : DEFAULT_PREFERENCES.theme,
      language: isValidLanguage(parsed.language) ? parsed.language : DEFAULT_PREFERENCES.language,
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(preferences: UserPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // Ignore storage errors (e.g. quota exceeded or private mode).
  }
}

export interface UserPreferencesProviderProps {
  children: React.ReactNode;
  initialPreferences?: Partial<UserPreferences>;
}

export const UserPreferencesProvider: React.FC<UserPreferencesProviderProps> = ({
  children,
  initialPreferences,
}) => {
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...loadPreferences(),
    ...initialPreferences,
  }));

  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    const root = document.documentElement;
    if (preferences.theme === 'system') {
      const prefersDark =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
    } else {
      root.setAttribute('data-theme', preferences.theme);
    }
  }, [preferences.theme]);

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }
    document.documentElement.setAttribute('lang', preferences.language);
  }, [preferences.language]);

  const updatePreferences = useCallback((updates: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...updates }));
  }, []);

  const setTheme = useCallback((theme: Theme) => {
    setPreferences((prev) => ({ ...prev, theme }));
  }, []);

  const setLanguage = useCallback((language: Language) => {
    setPreferences((prev) => ({ ...prev, language }));
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences({ ...DEFAULT_PREFERENCES });
  }, []);

  const value = useMemo<UserPreferencesContextValue>(
    () => ({
      preferences,
      theme: preferences.theme,
      language: preferences.language,
      setTheme,
      setLanguage,
      updatePreferences,
      resetPreferences,
    }),
    [preferences, setTheme, setLanguage, updatePreferences, resetPreferences]
  );

  return (
    <UserPreferencesContext.Provider value={value}>{children}</UserPreferencesContext.Provider>
  );
};

export function useUserPreferences(): UserPreferencesContextValue {
  const context = useContext(UserPreferencesContext);
  if (!context) {
    throw new Error('useUserPreferences must be used within a UserPreferencesProvider');
  }
  return context;
}

export default UserPreferencesContext;
