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
