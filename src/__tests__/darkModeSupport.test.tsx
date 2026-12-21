import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ThemeProvider, useTheme } from "../contexts/ThemeContext";
import ThemeToggle from "../components/ThemeToggle";

/** matchMedia for prefers-color-scheme that the test can flip. */
function mockSystemTheme(dark: boolean) {
  let isDark = dark;
  const listeners = new Set<() => void>();
  window.matchMedia = jest.fn((query: string) => ({
    media: query,
    get matches() {
      return query.includes("dark") ? isDark : false;
    },
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  })) as unknown as typeof window.matchMedia;
  return {
    set(next: boolean) {
      isDark = next;
      act(() => listeners.forEach((fn) => fn()));
    },
    listenerCount: () => listeners.size,
  };
}

function Probe() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button onClick={() => setTheme("dark")}>Use dark</button>
      <button onClick={() => setTheme("light")}>Use light</button>
      <button onClick={() => setTheme("system")}>Use system</button>
    </div>
  );
}

const root = () => document.documentElement;

describe("Dark mode support", () => {
  beforeEach(() => {
    localStorage.clear();
    root().className = "";
    root().removeAttribute("data-theme");
    root().style.colorScheme = "";
  });

  it("follows the system preference by default", () => {
    mockSystemTheme(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("theme")).toHaveTextContent("system");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    expect(root()).toHaveClass("dark");
    expect(root()).toHaveAttribute("data-theme", "dark");
  });

  it("switches between light, dark and system, including from the toggle button", () => {
    mockSystemTheme(false);
    render(
      <ThemeProvider>
        <ThemeToggle />
        <Probe />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Use dark" }));
    expect(root()).toHaveClass("dark");

    fireEvent.click(screen.getByRole("button", { name: "Use light" }));
    expect(root()).not.toHaveClass("dark");
    expect(root()).toHaveAttribute("data-theme", "light");

    // The toggle cycles light → dark → system and labels the next step.
    const toggle = screen.getByRole("button", { name: "Switch to dark mode" });
    fireEvent.click(toggle);
    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(toggle).toHaveAccessibleName("Switch to system mode");
    fireEvent.click(toggle);
    expect(screen.getByTestId("theme")).toHaveTextContent("system");
    expect(toggle).toHaveAccessibleName("Switch to light mode");
  });

  it("persists the choice and restores it on the next visit", () => {
    mockSystemTheme(false);
    const { unmount } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Use dark" }));
    expect(localStorage.getItem("split-theme")).toBe("dark");
    unmount();
    root().className = "";

    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(root()).toHaveClass("dark");

    // An unknown stored value is ignored.
    localStorage.setItem("split-theme", "sepia");
    const { getAllByTestId } = render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(getAllByTestId("theme")[1]).toHaveTextContent("system");
  });

  it("tracks system preference changes only while in system mode", () => {
    const system = mockSystemTheme(false);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(root()).not.toHaveClass("dark");
    system.set(true);
    expect(root()).toHaveClass("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");

    fireEvent.click(screen.getByRole("button", { name: "Use light" }));
    expect(system.listenerCount()).toBe(0); // stops listening once a theme is chosen
    system.set(false);
    system.set(true);
    expect(root()).not.toHaveClass("dark");
  });

  it("sets the color scheme so native controls and scrollbars match the theme", () => {
    mockSystemTheme(false);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(root().style.colorScheme).toBe("light");
    fireEvent.click(screen.getByRole("button", { name: "Use dark" }));
    expect(root().style.colorScheme).toBe("dark");
    // Tailwind's dark: variants key off the same class the provider sets.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    expect(require("../../tailwind.config").darkMode).toBe("class");
  });

  it("honours a forced theme without overwriting the user's saved choice", () => {
    mockSystemTheme(false);
    localStorage.setItem("split-theme", "light");
    render(
      <ThemeProvider forcedTheme="dark">
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("theme")).toHaveTextContent("dark");
    expect(root()).toHaveClass("dark");
    expect(localStorage.getItem("split-theme")).toBe("light");
  });
});
