import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { I18nProvider, loadMessages, messageLoaders, useI18n } from "../components/I18nProvider";
import LanguageSwitcher from "../components/LanguageSwitcher";
import {
  detectLocale,
  formatCurrency,
  formatDate,
  formatList,
  formatRelativeTime,
  getDirection,
  translate,
} from "../lib/i18nFormat";
import { SUPPORTED_LOCALES } from "../lib/i18nTypes";
import en from "../messages/en.json";
import es from "../messages/es.json";

function Probe() {
  const { t, locale, dir, formatCurrency: money } = useI18n();
  return (
    <div>
      <p data-testid="locale">{locale}</p>
      <p data-testid="dir">{dir}</p>
      <h1>{t("nav.dashboard")}</h1>
      <p data-testid="money">{money(1234.5, "EUR")}</p>
    </div>
  );
}

const setNavigatorLanguages = (languages: string[]) =>
  Object.defineProperty(window.navigator, "languages", { configurable: true, get: () => languages });

describe("Internationalization", () => {
  beforeEach(() => {
    localStorage.clear();
    setNavigatorLanguages(["en-US"]);
  });

  it("switches language from the language picker and remembers the choice", async () => {
    render(
      <I18nProvider>
        <LanguageSwitcher />
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByRole("heading")).toHaveTextContent("Dashboard");
    const picker = screen.getByRole("combobox", { name: "Select language" });
    expect(Array.from((picker as HTMLSelectElement).options).map((o) => o.value)).toEqual(SUPPORTED_LOCALES);

    fireEvent.change(picker, { target: { value: "es" } });
    await waitFor(() => expect(screen.getByTestId("locale")).toHaveTextContent("es"));
    expect(screen.getByRole("heading")).toHaveTextContent((es as { nav: { dashboard: string } }).nav.dashboard);
    expect(document.documentElement.lang).toBe("es");
    expect(localStorage.getItem("split-locale")).toBe("es");
  });

  it("starts in the saved language, or the browser's language when none is saved", async () => {
    setNavigatorLanguages(["pt-BR", "en"]);
    const { unmount } = render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("locale")).toHaveTextContent("pt"));
    unmount();

    localStorage.setItem("split-locale", "fr");
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    await waitFor(() => expect(screen.getByTestId("locale")).toHaveTextContent("fr"));
    expect(detectLocale(["de-DE", "es-MX"], SUPPORTED_LOCALES, "en")).toBe("es");
    expect(detectLocale(["de-DE"], SUPPORTED_LOCALES, "en")).toBe("en");
  });

  it("loads each language's translations on demand, once", async () => {
    const spy = jest.spyOn(messageLoaders, "fr");
    const first = await loadMessages("fr");
    const second = await loadMessages("fr");
    expect(second).toBe(first);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(1); // cached after the first load
    expect(await loadMessages("en")).toBe(en);
    spy.mockRestore();
  });

  it("falls back to English for keys a language is missing, instead of showing the key", () => {
    const partial = { nav: { dashboard: "Panel" } };
    expect(translate("es", partial, en, "nav.dashboard")).toBe("Panel");
    expect(translate("es", partial, en, "nav.contacts")).toBe(en.nav.contacts);
    expect(translate("es", partial, en, "does.not.exist")).toBe("does.not.exist");
  });

  it("fills placeholders and picks plural forms", () => {
    const messages = {
      greet: "Hello {name}",
      invoices: "{count} invoice",
      invoices_plural: "{count} invoices",
      files_few: "{count} ملفات",
      files: "{count} ملف",
    };
    expect(translate("en", messages, undefined, "greet", { name: "Ada" })).toBe("Hello Ada");
    expect(translate("en", messages, undefined, "greet")).toBe("Hello {name}");
    expect(translate("en", messages, undefined, "invoices", { count: 1 })).toBe("1 invoice");
    expect(translate("en", messages, undefined, "invoices", { count: 1200 })).toBe("1,200 invoices");
    // Arabic uses the "few" category for 3-10.
    // The count is written with Arabic number formatting (digits depend on the ICU data).
    expect(translate("ar", messages, undefined, "files", { count: 3 })).toBe(`${new Intl.NumberFormat("ar").format(3)} ملفات`);
    expect(translate("ar", messages, undefined, "files", { count: 1 })).toBe(`${new Intl.NumberFormat("ar").format(1)} ملف`);
  });

  it("formats numbers, currencies, dates, relative times and lists per locale", () => {
    expect(formatCurrency("en-US", 1234.5, "USD")).toBe("$1,234.50");
    expect(formatCurrency("de-DE", 1234.5, "EUR")).toMatch(/^1\.234,50\s€$/);
    // Asset codes Intl does not know are shown with the locale's number format.
    expect(formatCurrency("fr", 1234.5, "USDC")).toBe(`${new Intl.NumberFormat("fr").format(1234.5)} USDC`);
    expect(() => new Intl.NumberFormat("fr", { style: "currency", currency: "USDC" })).toThrow(RangeError);
    expect(formatDate("en-US", Date.UTC(2026, 0, 15, 12), { dateStyle: "long", timeZone: "UTC" })).toBe("January 15, 2026");
    expect(formatDate("es", Date.UTC(2026, 0, 15, 12), { dateStyle: "long", timeZone: "UTC" })).toBe("15 de enero de 2026");
    const now = Date.UTC(2026, 0, 15);
    expect(formatRelativeTime("en", now - 3 * 86400_000, now)).toBe("3 days ago");
    expect(formatRelativeTime("en", now + 2 * 3600_000, now)).toBe("in 2 hours");
    expect(formatList("en", ["Ana", "Bo", "Cy"])).toBe("Ana, Bo, and Cy");
  });

  it("switches the document to right-to-left for Arabic and back", async () => {
    expect(getDirection("ar")).toBe("rtl");
    expect(getDirection("he-IL")).toBe("rtl");
    expect(getDirection("en")).toBe("ltr");

    render(
      <I18nProvider>
        <LanguageSwitcher />
        <Probe />
      </I18nProvider>,
    );
    const picker = screen.getByRole("combobox", { name: "Select language" });
    fireEvent.change(picker, { target: { value: "ar" } });
    await waitFor(() => expect(screen.getByTestId("dir")).toHaveTextContent("rtl"));
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("ar");
    expect(screen.getByRole("heading")).toHaveTextContent("لوحة التحكم");
    // A key Arabic does not translate yet still shows English.
    expect(translate("ar", (await loadMessages("ar")), en, "dashboard.title" as string)).not.toBe("dashboard.title");

    await act(async () => {
      fireEvent.change(picker, { target: { value: "en" } });
    });
    await waitFor(() => expect(document.documentElement.dir).toBe("ltr"));
  });
});
