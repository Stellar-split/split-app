"use client";

/**
 * Accessibility building blocks: screen-reader announcements, keyboard
 * navigation for composite widgets, focus management for overlays, accessible
 * icon buttons, and colour-contrast correction on top of `lib/contrast`.
 */

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { WCAG_AA_CONTRAST_RATIO, contrastRatio, hexToRgb } from "./contrast";

// ---------------------------------------------------------------------------
// Screen reader announcements
// ---------------------------------------------------------------------------

export type Politeness = "polite" | "assertive";
type Announce = (message: string, politeness?: Politeness) => void;

const AnnouncerContext = createContext<Announce | null>(null);

const srOnly = "sr-only absolute w-px h-px p-0 -m-px overflow-hidden whitespace-nowrap border-0";

/**
 * Renders one polite and one assertive live region and lets any component
 * announce through `useAnnouncer()`. Repeating the same message is announced
 * again: the region is cleared first so screen readers see a change.
 */
export function LiveAnnouncerProvider({ children, clearAfterMs = 5000 }: { children: ReactNode; clearAfterMs?: number }) {
  const [messages, setMessages] = useState<Record<Politeness, string>>({ polite: "", assertive: "" });
  const timers = useRef<Partial<Record<Politeness, ReturnType<typeof setTimeout>>>>({});

  const announce = useCallback<Announce>(
    (message, politeness = "polite") => {
      clearTimeout(timers.current[politeness]);
      setMessages((m) => ({ ...m, [politeness]: "" }));
      // Set on the next tick so a repeated message is still a change.
      timers.current[politeness] = setTimeout(() => {
        setMessages((m) => ({ ...m, [politeness]: message }));
        timers.current[politeness] = setTimeout(() => setMessages((m) => ({ ...m, [politeness]: "" })), clearAfterMs);
      }, 50);
    },
    [clearAfterMs],
  );

  useEffect(() => () => Object.values(timers.current).forEach((t) => clearTimeout(t)), []);

  return (
    <AnnouncerContext.Provider value={announce}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true" className={srOnly} data-testid="announcer-polite">
        {messages.polite}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className={srOnly} data-testid="announcer-assertive">
        {messages.assertive}
      </div>
    </AnnouncerContext.Provider>
  );
}

export function useAnnouncer(): Announce {
  const announce = useContext(AnnouncerContext);
  if (!announce) throw new Error("useAnnouncer must be used inside <LiveAnnouncerProvider>");
  return announce;
}

// ---------------------------------------------------------------------------
// Keyboard navigation
// ---------------------------------------------------------------------------

export interface RovingOptions {
  count: number;
  orientation?: "horizontal" | "vertical" | "both";
  /** Wrap from the last item to the first and back. Defaults to true. */
  loop?: boolean;
  isDisabled?: (index: number) => boolean;
  initialIndex?: number;
  onActivate?: (index: number) => void;
}

/**
 * Roving tabindex for toolbars, menus, tabs and listboxes: one Tab stop for
 * the whole widget, arrow keys move between items (skipping disabled ones),
 * Home/End jump to the ends, Enter/Space activate.
 */
export function useRovingTabIndex({
  count,
  orientation = "vertical",
  loop = true,
  isDisabled = () => false,
  initialIndex = 0,
  onActivate,
}: RovingOptions) {
  const [active, setActive] = useState(initialIndex);
  const refs = useRef<(HTMLElement | null)[]>([]);

  const step = useCallback(
    (from: number, delta: number) => {
      let i = from;
      for (let n = 0; n < count; n++) {
        i += delta;
        if (i < 0 || i >= count) {
          if (!loop) return from;
          i = (i + count) % count;
        }
        if (!isDisabled(i)) return i;
      }
      return from;
    },
    [count, isDisabled, loop],
  );

  const focus = useCallback((i: number) => {
    setActive(i);
    refs.current[i]?.focus();
  }, []);

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const next = orientation !== "horizontal" ? ["ArrowDown"] : [];
      const prev = orientation !== "horizontal" ? ["ArrowUp"] : [];
      if (orientation !== "vertical") {
        next.push("ArrowRight");
        prev.push("ArrowLeft");
      }
      let target: number | null = null;
      if (next.includes(e.key)) target = step(active, 1);
      else if (prev.includes(e.key)) target = step(active, -1);
      else if (e.key === "Home") target = step(-1, 1);
      else if (e.key === "End") target = step(count, -1);
      else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!isDisabled(active)) onActivate?.(active);
        return;
      }
      if (target === null) return;
      e.preventDefault();
      focus(target);
    },
    [active, count, focus, isDisabled, onActivate, orientation, step],
  );

  const getItemProps = (index: number) => ({
    ref: (el: HTMLElement | null) => {
      refs.current[index] = el;
    },
    tabIndex: index === active ? 0 : -1,
    "aria-disabled": isDisabled(index) || undefined,
    onKeyDown,
    onFocus: () => setActive(index),
  });

  return { activeIndex: active, setActiveIndex: focus, getItemProps };
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * While `active`, moves focus into `container` and returns it to whatever
 * had focus before once `active` turns false or the component unmounts.
 */
export function useFocusReturn(container: RefObject<HTMLElement>, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const previous = document.activeElement as HTMLElement | null;
    const first = container.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? container.current)?.focus();
    return () => previous?.focus?.();
  }, [active, container]);
}

// ---------------------------------------------------------------------------
// ARIA labels
// ---------------------------------------------------------------------------

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required: an icon-only button has no text for screen readers to read. */
  label: string;
  icon: ReactNode;
}

/** An icon-only button whose label is its accessible name and tooltip; the icon is hidden from assistive tech. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, className = "", type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${className}`}
      {...rest}
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
});

/**
 * Interactive elements under `root` that have no accessible name, for audits
 * and tests. Checks aria-label, aria-labelledby, text, alt and <label>.
 */
export function findUnlabelledControls(root: ParentNode): HTMLElement[] {
  const controls = root.querySelectorAll<HTMLElement>("button, a[href], input:not([type=hidden]), select, textarea, [role=button]");
  return Array.from(controls).filter((el) => {
    if (el.getAttribute("aria-label")?.trim()) return false;
    const labelledby = el.getAttribute("aria-labelledby");
    if (labelledby && labelledby.split(/\s+/).some((id) => document.getElementById(id)?.textContent?.trim())) return false;
    if (el.textContent?.trim() && !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) return false;
    if (el.querySelector("img[alt]:not([alt=''])")) return false;
    const id = el.getAttribute("id");
    if (id && root.querySelector(`label[for="${id}"]`)?.textContent?.trim()) return false;
    if (el.closest("label")?.textContent?.trim()) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// Colour contrast
// ---------------------------------------------------------------------------

/** Black or white, whichever reads better on `background`. */
export function readableTextColor(background: string): "#000000" | "#ffffff" {
  return contrastRatio("#000000", background) >= contrastRatio("#ffffff", background) ? "#000000" : "#ffffff";
}

const toHex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

/**
 * The colour closest to `foreground` (same hue, darkened or lightened) that
 * reaches `minRatio` against `background`. Returns `foreground` unchanged when
 * it already passes, or the readable black/white when nothing closer does.
 */
export function ensureContrast(foreground: string, background: string, minRatio = WCAG_AA_CONTRAST_RATIO): string {
  if (contrastRatio(foreground, background) >= minRatio) return foreground.toLowerCase();
  const rgb = hexToRgb(foreground);
  if (!rgb) return readableTextColor(background);
  const target = readableTextColor(background) === "#000000" ? 0 : 255;
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const candidate = toHex(rgb.r + (target - rgb.r) * t, rgb.g + (target - rgb.g) * t, rgb.b + (target - rgb.b) * t);
    if (contrastRatio(candidate, background) >= minRatio) return candidate;
  }
  return readableTextColor(background);
}

/** Memoised `ensureContrast` for use in render. */
export function useAccessibleColor(foreground: string, background: string, minRatio?: number) {
  return useMemo(() => ensureContrast(foreground, background, minRatio), [foreground, background, minRatio]);
}
