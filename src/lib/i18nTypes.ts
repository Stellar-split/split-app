export type Locale = "en" | "es" | "pt" | "fr" | "ar";

export const SUPPORTED_LOCALES: Locale[] = ["en", "es", "pt", "fr", "ar"];

/** Each language's name in that language, for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Español",
  pt: "Português",
  fr: "Français",
  ar: "العربية",
};
