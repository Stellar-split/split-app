/**
 * Locale-aware helpers for the app's i18n: message lookup with English
 * fallback, `{placeholder}` interpolation, plurals, text direction, locale
 * detection, and number / currency / date / list formatting through `Intl`.
 */

export type Messages = { [key: string]: string | Messages };
export type Params = Record<string, string | number>;

/** Languages written right to left. */
export const RTL_LANGUAGES = ["ar", "he", "fa", "ur", "ps", "yi"];

export function getDirection(locale: string): "rtl" | "ltr" {
  return RTL_LANGUAGES.includes(locale.toLowerCase().split(/[-_]/)[0]) ? "rtl" : "ltr";
}

function lookup(messages: Messages | undefined, key: string): string | undefined {
  let value: string | Messages | undefined = messages;
  for (const part of key.split(".")) {
    if (!value || typeof value !== "object") return undefined;
    value = value[part];
  }
  return typeof value === "string" ? value : undefined;
}

/** Replaces `{name}` with `params.name`; unknown placeholders are left as they are. */
export function interpolate(template: string, params: Params = {}): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/**
 * Looks a key up in `messages`, then in `fallback`, and fills its placeholders.
 * With a numeric `params.count`, picks the plural form: `key_<category>` (for
 * example `key_few` in Arabic) if present, else `key_plural` for anything but
 * "one", else `key`. Returns the key itself only when no language has it.
 */
export function translate(
  locale: string,
  messages: Messages | undefined,
  fallback: Messages | undefined,
  key: string,
  params?: Params,
): string {
  const candidates = [key];
  if (typeof params?.count === "number") {
    const category = new Intl.PluralRules(locale).select(params.count);
    candidates.unshift(`${key}_${category}`);
    if (category !== "one") candidates.splice(1, 0, `${key}_plural`);
  }
  for (const source of [messages, fallback]) {
    for (const candidate of candidates) {
      const found = lookup(source, candidate);
      if (found !== undefined) {
        const count = params?.count;
        const formatted = typeof count === "number" ? { ...params, count: formatNumber(locale, count) } : params;
        return interpolate(found, formatted);
      }
    }
  }
  return key;
}

/**
 * The first supported locale matching the user's languages, by exact tag
 * then by base language ("pt-BR" → "pt"), else `fallback`.
 */
export function detectLocale<L extends string>(preferred: readonly string[], supported: readonly L[], fallback: L): L {
  for (const tag of preferred) {
    const lower = tag.toLowerCase();
    const exact = supported.find((s) => s.toLowerCase() === lower);
    if (exact) return exact;
    const base = supported.find((s) => s.toLowerCase() === lower.split(/[-_]/)[0]);
    if (base) return base;
  }
  return fallback;
}

export function formatNumber(locale: string, value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/**
 * Formats an amount with its currency. ISO codes use the locale's currency
 * format; asset codes Intl does not know (USDC, XLM) get a locale-formatted
 * number followed by the code, instead of throwing a RangeError.
 */
export function formatCurrency(locale: string, amount: number, currency: string, maximumFractionDigits = 2): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits }).format(amount);
  } catch {
    return `${formatNumber(locale, amount, { minimumFractionDigits: 0, maximumFractionDigits: 7 })} ${currency}`;
  }
}

export function formatDate(locale: string, date: Date | number | string, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }): string {
  return new Intl.DateTimeFormat(locale, options).format(new Date(date));
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

/** "3 days ago", "in 2 hours", in the given locale. */
export function formatRelativeTime(locale: string, date: Date | number, now: Date | number = Date.now()): string {
  const seconds = Math.round((new Date(date).getTime() - new Date(now).getTime()) / 1000);
  const [unit, size] = UNITS.find(([, s]) => Math.abs(seconds) >= s) ?? UNITS[UNITS.length - 1];
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(Math.round(seconds / size), unit);
}

export function formatList(locale: string, items: string[], type: "conjunction" | "disjunction" = "conjunction"): string {
  return new Intl.ListFormat(locale, { style: "long", type }).format(items);
}
