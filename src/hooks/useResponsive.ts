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

export type DeviceType = "mobile" | "tablet" | "desktop";
export type Orientation = "portrait" | "landscape";

export interface ViewportState {
  width: number;
  height: number;
  deviceType: DeviceType;
  orientation: Orientation;
  breakpoint: Breakpoint;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
}

/** Classify a viewport width into a coarse device type. */
export function getDeviceType(width: number): DeviceType {
  if (width < BREAKPOINTS.md) return "mobile";
  if (width < BREAKPOINTS.lg) return "tablet";
  return "desktop";
}

/** Orientation implied by the viewport dimensions. */
export function getOrientation(width: number, height: number): Orientation {
  return width >= height ? "landscape" : "portrait";
}

function readViewport(): ViewportState {
  const width = typeof window !== "undefined" ? window.innerWidth || 0 : 0;
  const height = typeof window !== "undefined" ? window.innerHeight || 0 : 0;
  const deviceType = getDeviceType(width);
  return {
    width,
    height,
    deviceType,
    orientation: getOrientation(width, height),
    breakpoint: getBreakpoint(width),
    isMobile: deviceType === "mobile",
    isTablet: deviceType === "tablet",
    isDesktop: deviceType === "desktop",
  };
}

/**
 * Tracks viewport size, device type and orientation, updating on resize and
 * orientation changes. Safe during SSR (reports a zero-sized desktop viewport).
 */
export function useViewportDetection(): ViewportState {
  const [state, setState] = useState<ViewportState>(readViewport);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let frame: number | null = null;
    const update = () => {
      frame = null;
      setState((prev) => {
        const next = readViewport();
        return prev.width === next.width &&
          prev.height === next.height &&
          prev.deviceType === next.deviceType &&
          prev.orientation === next.orientation
          ? prev
          : next;
      });
    };
    const schedule = () => {
      if (frame !== null) return;
      if (typeof window.requestAnimationFrame === "function") {
        frame = window.requestAnimationFrame(update);
      } else {
        update();
      }
    };

    update();
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);
    const orientation = typeof window.screen !== "undefined" ? window.screen.orientation : undefined;
    orientation?.addEventListener?.("change", schedule);

    return () => {
      if (frame !== null && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      orientation?.removeEventListener?.("change", schedule);
    };
  }, []);

  return state;
}

export interface OrientationState {
  orientation: Orientation;
  /** Degrees of rotation from the device's natural orientation. */
  angle: number;
  /** True when the viewport is wider than it is tall. */
  isLandscape: boolean;
  /** True when the viewport is taller than it is wide. */
  isPortrait: boolean;
}

const ORIENTATION_STORAGE_KEY = "app:orientation";

function readStoredOrientation(): Orientation | null {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") return null;
    const value = window.localStorage.getItem(ORIENTATION_STORAGE_KEY);
    return value === "portrait" || value === "landscape" ? value : null;
  } catch {
    return null;
  }
}

function writeStoredOrientation(orientation: Orientation): void {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") return;
    window.localStorage.setItem(ORIENTATION_STORAGE_KEY, orientation);
  } catch {
    // Storage may be unavailable (private mode, quota); orientation still works in memory.
  }
}

function readOrientationState(): OrientationState {
  const width = typeof window !== "undefined" ? window.innerWidth || 0 : 0;
  const height = typeof window !== "undefined" ? window.innerHeight || 0 : 0;
  const orientation = getOrientation(width, height);
  const screenOrientation = typeof window !== "undefined" && typeof window.screen !== "undefined" ? window.screen.orientation : undefined;
  let angle = 0;
  if (screenOrientation && typeof screenOrientation.angle === "number") {
    angle = screenOrientation.angle;
  } else if (typeof window !== "undefined" && typeof window.orientation === "number") {
    angle = window.orientation;
  }
  return {
    orientation,
    angle,
    isLandscape: orientation === "landscape",
    isPortrait: orientation === "portrait",
  };
}

export interface OrientationOptions {
  /** Persist the latest orientation to localStorage. Defaults to true. */
  persist?: boolean;
}

/**
 * Tracks device orientation and rotation angle, listening to both the legacy
 * `orientationchange` event and `screen.orientation` changes. Optionally
 * persists the orientation so layouts can be restored on reload.
 */
export function useOrientationHandling({ persist = true }: OrientationOptions = {}): OrientationState {
  const [state, setState] = useState<OrientationState>(() => {
    const current = readOrientationState();
    if (persist) {
      const stored = readStoredOrientation();
      if (stored && stored !== current.orientation) {
        return { ...current, orientation: stored, isLandscape: stored === "landscape", isPortrait: stored === "portrait" };
      }
    }
    return current;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => {
      const next = readOrientationState();
      setState((prev) =>
        prev.orientation === next.orientation && prev.angle === next.angle ? prev : next,
      );
    };

    update();
    window.addEventListener("orientationchange", update);
    window.addEventListener("resize", update);
    const screenOrientation = typeof window.screen !== "undefined" ? window.screen.orientation : undefined;
    screenOrientation?.addEventListener?.("change", update);

    return () => {
      window.removeEventListener("orientationchange", update);
      window.removeEventListener("resize", update);
      screenOrientation?.removeEventListener?.("change", update);
    };
  }, []);

  useEffect(() => {
    if (!persist) return;
    writeStoredOrientation(state.orientation);
  }, [persist, state.orientation]);

  return state;
}

/** Convenience hook combining viewport detection with orientation handling. */
export function useResponsiveLayout(options?: OrientationOptions) {
  const viewport = useViewportDetection();
  const orientation = useOrientationHandling(options);
  return useMemo(() => ({ ...viewport, ...orientation }), [viewport, orientation]);
}
