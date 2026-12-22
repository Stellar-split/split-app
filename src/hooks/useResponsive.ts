"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";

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

export interface PinchOptions {
  /** Called on every move while two fingers are down. */
  onPinch?: (scale: number, distance: number) => void;
  /** Called once when the pinch ends, with the final scale relative to the start distance. */
  onPinchEnd?: (scale: number) => void;
  /** Called once when the pinch starts. */
  onPinchStart?: (distance: number) => void;
}

function touchDistance(a: { clientX: number; clientY: number }, b: { clientX: number; clientY: number }): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/**
 * Two-finger pinch detection. `scale` is the current distance between the
 * fingers divided by the distance when the pinch began (1 = unchanged).
 * Spread the result onto the element that should respond.
 */
export function usePinch({ onPinch, onPinchStart, onPinchEnd }: PinchOptions = {}) {
  const startDistance = useRef<number | null>(null);
  const lastScale = useRef(1);

  const reset = useCallback(() => {
    startDistance.current = null;
    lastScale.current = 1;
  }, []);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const d = touchDistance(e.touches[0], e.touches[1]);
      if (d <= 0) return;
      startDistance.current = d;
      lastScale.current = 1;
      onPinchStart?.(d);
    },
    [onPinchStart],
  );

  const onTouchMove = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length !== 2 || startDistance.current === null) return;
      const d = touchDistance(e.touches[0], e.touches[1]);
      const scale = d / startDistance.current;
      lastScale.current = scale;
      onPinch?.(scale, d);
    },
    [onPinch],
  );

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (startDistance.current === null) return;
      // A pinch ends once fewer than two fingers remain.
      if (e.touches.length < 2) {
        const scale = lastScale.current;
        reset();
        onPinchEnd?.(scale);
      }
    },
    [onPinchEnd, reset],
  );

  const onTouchCancel = useCallback(() => {
    reset();
  }, [reset]);

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel };
}

export interface LongPressOptions {
  onLongPress: (point: { x: number; y: number }) => void;
  /** How long the finger must stay down, in ms. Defaults to 500. */
  durationMs?: number;
  /** How far the finger may drift, in px, before the press is cancelled. Defaults to 10. */
  moveTolerance?: number;
}

/**
 * Timer-based long-press detection. The press fires once the finger has been
 * held for `durationMs` without moving more than `moveTolerance` px; lifting
 * early or drifting cancels it. The timer is cleared on unmount.
 */
export function useLongPress({ onLongPress, durationMs = 500, moveTolerance = 10 }: LongPressOptions) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const onLongPressRef = useRef(onLongPress);
  onLongPressRef.current = onLongPress;

  const clear = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    origin.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      clear();
      const point = { x: t.clientX, y: t.clientY };
      origin.current = point;
      timer.current = setTimeout(() => {
        timer.current = null;
        if (!origin.current) return;
        onLongPressRef.current(point);
      }, durationMs);
    },
    [clear, durationMs],
  );

  const onTouchMove = useCallback(
    (e: TouchEvent) => {
      const o = origin.current;
      const t = e.touches[0];
      if (!o || !t) return;
      if (Math.hypot(t.clientX - o.x, t.clientY - o.y) > moveTolerance) clear();
    },
    [clear, moveTolerance],
  );

  const onTouchEnd = useCallback(() => clear(), [clear]);
  const onTouchCancel = useCallback(() => clear(), [clear]);

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel };
}

export interface GestureOptions {
  onSwipe?: (direction: SwipeDirection) => void;
  onPinch?: (scale: number, distance: number) => void;
  onPinchStart?: (distance: number) => void;
  onPinchEnd?: (scale: number) => void;
  onLongPress?: (point: { x: number; y: number }) => void;
  swipeThreshold?: number;
  swipeMaxDurationMs?: number;
  longPressDurationMs?: number;
  longPressMoveTolerance?: number;
  now?: () => number;
}

/**
 * Combined touch gesture handlers: swipe, pinch and long press. Spread the
 * result onto the element that should respond. Each gesture is detected
 * independently, so a pinch does not also register as a swipe.
 */
export function useGestures({
  onSwipe,
  onPinch,
  onPinchStart,
  onPinchEnd,
  onLongPress,
  swipeThreshold = 50,
  swipeMaxDurationMs = 600,
  longPressDurationMs = 500,
  longPressMoveTolerance = 10,
  now = () => Date.now(),
}: GestureOptions = {}) {
  const swipe = useSwipe({
    onSwipe: (direction) => onSwipe?.(direction),
    threshold: swipeThreshold,
    maxDurationMs: swipeMaxDurationMs,
    now,
  });
  const pinch = usePinch({ onPinch, onPinchStart, onPinchEnd });
  const longPress = useLongPress({
    onLongPress: (point) => onLongPress?.(point),
    durationMs: longPressDurationMs,
    moveTolerance: longPressMoveTolerance,
  });

  const onTouchStart = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        pinch.onTouchStart(e);
        return;
      }
      swipe.onTouchStart(e);
      longPress.onTouchStart(e);
    },
    [longPress, pinch, swipe],
  );

  const onTouchMove = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        pinch.onTouchMove(e);
        return;
      }
      longPress.onTouchMove(e);
    },
    [longPress, pinch],
  );

  const onTouchEnd = useCallback(
    (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        pinch.onTouchEnd(e);
        return;
      }
      pinch.onTouchEnd(e);
      longPress.onTouchEnd(e);
      swipe.onTouchEnd(e);
    },
    [longPress, pinch, swipe],
  );

  const onTouchCancel = useCallback(
    (e: TouchEvent) => {
      pinch.onTouchCancel();
      longPress.onTouchCancel();
      swipe.onTouchEnd(e);
    },
    [longPress, pinch, swipe],
  );

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel };
}
