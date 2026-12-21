"use client";

import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";

/** Tailwind's default breakpoints, in px, so JS and CSS agree on what "md" means. */
export const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 } as const;
export type Breakpoint = "xs" | keyof typeof BREAKPOINTS;

/** The largest breakpoint whose minimum width `width` reaches. */
export function getBreakpoint(width: number): Breakpoint {
  let current: Breakpoint = "xs";
  for (const [name, min] of Object.entries(BREAKPOINTS) as [keyof typeof BREAKPOINTS, number][]) {
    if (width >= min) current = name;
  }
  return current;
}

/**
 * Whether a media query matches, kept current through the MediaQueryList
 * `change` event rather than a resize listener, so nothing runs per pixel
 * of resizing. Returns `false` during SSR.
 */
export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(query).matches : false);
  const [matches, setMatches] = useState(get);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    setMatches(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** The current breakpoint and the three layout classes the app designs for. */
export function useBreakpoint() {
  const sm = useMediaQuery(`(min-width: ${BREAKPOINTS.sm}px)`);
  const md = useMediaQuery(`(min-width: ${BREAKPOINTS.md}px)`);
  const lg = useMediaQuery(`(min-width: ${BREAKPOINTS.lg}px)`);
  const xl = useMediaQuery(`(min-width: ${BREAKPOINTS.xl}px)`);
  const xxl = useMediaQuery(`(min-width: ${BREAKPOINTS["2xl"]}px)`);
  const breakpoint: Breakpoint = xxl ? "2xl" : xl ? "xl" : lg ? "lg" : md ? "md" : sm ? "sm" : "xs";
  return { breakpoint, isMobile: !md, isTablet: md && !lg, isDesktop: lg };
}

export type SwipeDirection = "left" | "right" | "up" | "down";

export interface SwipeOptions {
  onSwipe: (direction: SwipeDirection) => void;
  /** Minimum travel in px along the main axis. Defaults to 50. */
  threshold?: number;
  /** Longest gesture, in ms, still counted as a swipe. Defaults to 600. */
  maxDurationMs?: number;
  now?: () => number;
}

/**
 * Touch handlers that report a swipe once a gesture travels `threshold` px,
 * mostly along one axis, within `maxDurationMs`. Spread the result onto the
 * element that should respond.
 */
export function useSwipe({ onSwipe, threshold = 50, maxDurationMs = 600, now = () => Date.now() }: SwipeOptions) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) start.current = { x: t.clientX, y: t.clientY, t: now() };
    },
    [now],
  );

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      const s = start.current;
      start.current = null;
      const t = e.changedTouches[0];
      if (!s || !t || now() - s.t > maxDurationMs) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      const travel = horizontal ? Math.abs(dx) : Math.abs(dy);
      if (travel < threshold) return;
      onSwipe(horizontal ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    },
    [maxDurationMs, now, onSwipe, threshold],
  );

  return { onTouchStart, onTouchEnd };
}

/** Reads a JSON value from storage, falling back when unavailable or corrupt. */
function readStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked (private mode); state still lives in memory.
  }
}

export interface PersistedStateOptions<T> {
  /** localStorage key. Defaults to `"mobile-nav:" + key`. */
  storageKey?: string;
  /** Called when the stored value cannot be parsed or fails validation. */
  onError?: (error: unknown) => void;
}

/**
 * `useState` that mirrors its value into localStorage so navigation state
 * (active tab, open drawer, scroll position) survives reloads. SSR-safe: the
 * first render always uses `initialValue`, then the stored value is applied
 * after mount to avoid hydration mismatches.
 */
export function usePersistedState<T>(key: string, initialValue: T, options: PersistedStateOptions<T> = {}) {
  const storageKey = options.storageKey ?? `mobile-nav:${key}`;
  const [value, setValue] = useState<T>(initialValue);
  const hydrated = useRef(false);
  const onError = useRef(options.onError);
  onError.current = options.onError;

  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw !== null) setValue(JSON.parse(raw) as T);
    } catch (error) {
      onError.current?.(error);
    }
  }, [storageKey]);

  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        writeStored(storageKey, resolved);
        return resolved;
      });
    },
    [storageKey],
  );

  return [value, update] as const;
}

export interface DrawerState {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  toggle: () => void;
  setOpen: (open: boolean) => void;
}

export interface DrawerOptions {
  /** Controlled open state. When provided, the hook does not manage its own. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Close the drawer when the viewport grows past the mobile breakpoint. Defaults to true. */
  closeOnDesktop?: boolean;
  /** Close the drawer when Escape is pressed. Defaults to true. */
  closeOnEscape?: boolean;
}

/**
 * Open/closed state for the mobile navigation drawer. Closes automatically
 * when the viewport becomes desktop-sized or Escape is pressed, and locks
 * body scrolling while open.
 */
export function useDrawer(options: DrawerOptions = {}): DrawerState {
  const { open: controlled, defaultOpen = false, onOpenChange, closeOnDesktop = true, closeOnEscape = true } = options;
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const isControlled = controlled !== undefined;
  const isOpen = isControlled ? controlled : uncontrolled;
  const { isDesktop } = useBreakpoint();
  const onChange = useRef(onOpenChange);
  onChange.current = onOpenChange;

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolled(next);
      onChange.current?.(next);
    },
    [isControlled],
  );

  const open = useCallback(() => setOpen(true), [setOpen]);
  const close = useCallback(() => setOpen(false), [setOpen]);
  const toggle = useCallback(() => setOpen(!isOpen), [isOpen, setOpen]);

  useEffect(() => {
    if (closeOnDesktop && isDesktop && isOpen) setOpen(false);
  }, [closeOnDesktop, isDesktop, isOpen, setOpen]);

  useEffect(() => {
    if (!closeOnEscape || !isOpen || typeof window === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeOnEscape, isOpen, setOpen]);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  return { isOpen, open, close, toggle, setOpen };
}

export interface TabItem {
  id: string;
  label?: string;
  disabled?: boolean;
}

export interface TabsOptions {
  /** Tab ids in display order. */
  tabs: readonly (string | TabItem)[];
  /** Initial tab id. Defaults to the first enabled tab. */
  defaultTab?: string;
  /** Controlled active tab id. */
  activeTab?: string;
  onChange?: (tabId: string) => void;
  /** Persist the active tab under this key. Omit to keep it in memory only. */
  persistKey?: string;
  /** Wrap around at the ends when moving with next/previous. Defaults to true. */
  loop?: boolean;
}

export interface TabsState {
  activeTab: string;
  setActiveTab: (tabId: string) => void;
  nextTab: () => void;
  previousTab: () => void;
  tabs: TabItem[];
  isActive: (tabId: string) => boolean;
}

/**
 * Active-tab state for mobile tab navigation. Supports controlled and
 * uncontrolled use, optional persistence across reloads, and next/previous
 * movement that skips disabled tabs.
 */
export function useTabs(options: TabsOptions): TabsState {
  const { tabs: rawTabs, defaultTab, activeTab: controlled, onChange, persistKey, loop = true } = options;
  const tabs: TabItem[] = rawTabs.map((t) => (typeof t === "string" ? { id: t } : t));
  const enabled = tabs.filter((t) => !t.disabled);
  const fallback = defaultTab ?? enabled[0]?.id ?? tabs[0]?.id ?? "";

  const [stored, setStored] = usePersistedState<string>(persistKey ?? "tabs", fallback, {
    storageKey: persistKey ? `mobile-nav:${persistKey}` : undefined,
  });
  const [uncontrolled, setUncontrolled] = useState(fallback);
  const isControlled = controlled !== undefined;
  const activeTab = isControlled ? controlled : persistKey ? stored : uncontrolled;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const setActiveTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target || target.disabled) return;
      if (!isControlled) {
        if (persistKey) setStored(tabId);
        else setUncontrolled(tabId);
      }
      onChangeRef.current?.(tabId);
    },
    [isControlled, persistKey, setStored, tabs],
  );

  const step = useCallback(
    (delta: 1 | -1) => {
      if (enabled.length === 0) return;
      const index = enabled.findIndex((t) => t.id === activeTab);
      let nextIndex = index + delta;
      if (nextIndex < 0) nextIndex = loop ? enabled.length - 1 : 0;
      if (nextIndex >= enabled.length) nextIndex = loop ? 0 : enabled.length - 1;
      const target = enabled[nextIndex];
      if (target && target.id !== activeTab) setActiveTab(target.id);
    },
    [activeTab, enabled, loop, setActiveTab],
  );

  const nextTab = useCallback(() => step(1), [step]);
  const previousTab = useCallback(() => step(-1), [step]);
  const isActive = useCallback((tabId: string) => tabId === activeTab, [activeTab]);

  return { activeTab, setActiveTab, nextTab, previousTab, tabs, isActive };
}
