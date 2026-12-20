"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18nTypes";
import {
  detectLocale,
  formatCurrency,
  formatDate,
  formatList,
  formatNumber,
  formatRelativeTime,
  getDirection,
  translate,
  type Messages,
  type Params,
} from "@/lib/i18nFormat";
import enMessages from "@/messages/en.json";

interface I18nContextType {
  locale: Locale;
  dir: "ltr" | "rtl";
  /** True while the selected language's translations are being fetched. */
  loading: boolean;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Params) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  formatCurrency: (amount: number, currency: string) => string;
  formatDate: (date: Date | number | string, options?: Intl.DateTimeFormatOptions) => string;
  formatRelativeTime: (date: Date | number) => string;
  formatList: (items: string[]) => string;
}

const I18nContext = createContext<I18nContextType | undefined>(undefined);

const LOCALE_KEY = "split-locale";

/**
 * English ships in the main bundle and is the fallback for any missing key;
 * every other language is loaded on demand, once.
 */
export const messageLoaders: Record<Exclude<Locale, "en">, () => Promise<{ default: Messages } | Messages>> = {
  es: () => import("@/messages/es.json"),
  pt: () => import("@/messages/pt.json"),
  fr: () => import("@/messages/fr.json"),
  ar: () => import("@/messages/ar.json"),
};

const cache = new Map<Locale, Messages>([["en", enMessages as Messages]]);

export async function loadMessages(locale: Locale): Promise<Messages> {
  const cached = cache.get(locale);
  if (cached) return cached;
  const mod = await messageLoaders[locale as Exclude<Locale, "en">]();
  const messages = ((mod as { default?: Messages }).default ?? mod) as Messages;
  cache.set(locale, messages);
  return messages;
}

const isLocale = (value: unknown): value is Locale => SUPPORTED_LOCALES.includes(value as Locale);

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    // storage unavailable
  }
  const preferred = typeof navigator !== "undefined" ? navigator.languages ?? [navigator.language] : [];
  return detectLocale(preferred, SUPPORTED_LOCALES, "en");
}

function applyDocumentLocale(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = getDirection(locale);
}

export function I18nProvider({ children, initial }: { children: React.ReactNode; initial?: Locale }) {
  // Start in English on both server and client so hydration matches; the
  // saved or browser language is applied after mount.
  const [locale, setLocaleState] = useState<Locale>("en");
  const [messages, setMessages] = useState<Messages>(cache.get("en")!);
  const [loading, setLoading] = useState(false);
  const request = useRef(0);

  const switchTo = useCallback(async (next: Locale) => {
    const id = ++request.current;
    setLoading(!cache.has(next));
    try {
      const loaded = await loadMessages(next);
      if (id !== request.current) return; // a later switch won
      setMessages(loaded);
      setLocaleState(next);
      applyDocumentLocale(next);
    } catch {
      // Could not load the translations: stay on the current language.
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    applyDocumentLocale("en");
    const start = initial ?? initialLocale();
    if (start !== "en") void switchTo(start);
  }, [initial, switchTo]);

  const setLocale = useCallback(
    (next: Locale) => {
      if (!isLocale(next)) return;
      try {
        localStorage.setItem(LOCALE_KEY, next);
      } catch {
        // storage unavailable; the choice still applies for this session
      }
      void switchTo(next);
    },
    [switchTo],
  );

  const value = useMemo<I18nContextType>(
    () => ({
      locale,
      dir: getDirection(locale),
      loading,
      setLocale,
      t: (key, params) => translate(locale, messages, cache.get("en"), key, params),
      formatNumber: (v, o) => formatNumber(locale, v, o),
      formatCurrency: (amount, currency) => formatCurrency(locale, amount, currency),
      formatDate: (date, o) => formatDate(locale, date, o),
      formatRelativeTime: (date) => formatRelativeTime(locale, date),
      formatList: (items) => formatList(locale, items),
    }),
    [locale, loading, messages, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextType {
  const context = useContext(I18nContext);
  if (!context) {
    // Outside a provider: English, so callers still get real text.
    return {
      locale: "en",
      dir: "ltr",
      loading: false,
      setLocale: () => {},
      t: (key, params) => translate("en", cache.get("en"), undefined, key, params),
      formatNumber: (v, o) => formatNumber("en", v, o),
      formatCurrency: (a, c) => formatCurrency("en", a, c),
      formatDate: (d, o) => formatDate("en", d, o),
      formatRelativeTime: (d) => formatRelativeTime("en", d),
      formatList: (items) => formatList("en", items),
    };
  }
  return context;
}
