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

/** Ordered breakpoint names, smallest first, including the implicit "xs" base. */
export const BREAKPOINT_ORDER: readonly Breakpoint[] = ["xs", "sm", "md", "lg", "xl", "2xl"];

/** Alias of `getBreakpoint` for callers that think in terms of resolving a width. */
export const resolveBreakpoint = getBreakpoint;

/**
 * Build a media query string for a breakpoint. `direction` defaults to "min"
 * (mobile-first, `min-width`); pass "max" for a `max-width` query. "xs" has no
 * minimum of its own, so a "min" query for it matches everything.
 */
export function mediaQueryFor(breakpoint: Breakpoint, direction: "min" | "max" = "min"): string {
  if (breakpoint === "xs") {
    return direction === "min" ? "(min-width: 0px)" : `(max-width: ${BREAKPOINTS.sm - 1}px)`;
  }
  const px = BREAKPOINTS[breakpoint];
  return direction === "min" ? `(min-width: ${px}px)` : `(max-width: ${px - 1}px)`;
}

/** A value supplied per breakpoint; any breakpoint may be omitted. */
export type ResponsiveValue<T> = Partial<Record<Breakpoint, T>>;

/**
 * Resolve a responsive value for the given breakpoint, falling back to the
 * nearest smaller breakpoint that defines one (mobile-first). Returns
 * `undefined` when nothing at or below the breakpoint is defined.
 */
export function resolveValue<T>(valueByBreakpoint: ResponsiveValue<T>, currentBreakpoint: Breakpoint): T | undefined {
  const index = BREAKPOINT_ORDER.indexOf(currentBreakpoint);
  for (let i = index; i >= 0; i--) {
    const candidate = valueByBreakpoint[BREAKPOINT_ORDER[i]];
    if (candidate !== undefined) return candidate;
  }
  return undefined;
}

/** The current breakpoint and the three layout classes the app designs for. */
export function useBreakpoint() {
  const sm = useMediaQuery(mediaQueryFor("sm"));
  const md = useMediaQuery(mediaQueryFor("md"));
  const lg = useMediaQuery(mediaQueryFor("lg"));
  const xl = useMediaQuery(mediaQueryFor("xl"));
  const xxl = useMediaQuery(mediaQueryFor("2xl"));
  const breakpoint: Breakpoint = xxl ? "2xl" : xl ? "xl" : lg ? "lg" : md ? "md" : sm ? "sm" : "xs";
  return { breakpoint, isMobile: !md, isTablet: md && !lg, isDesktop: lg };
}

/**
 * Full responsive layout state: the current breakpoint, the layout classes,
 * and helpers for resolving responsive values and building media queries.
 */
export function useResponsiveLayout() {
  const { breakpoint, isMobile, isTablet, isDesktop } = useBreakpoint();
  const resolve = useCallback(<T,>(valueByBreakpoint: ResponsiveValue<T>) => resolveValue(valueByBreakpoint, breakpoint), [breakpoint]);
  const query = useCallback((bp: Breakpoint, direction: "min" | "max" = "min") => mediaQueryFor(bp, direction), []);
  return { breakpoint, isMobile, isTablet, isDesktop, resolve, resolveValue: resolve, mediaQueryFor: query };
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
