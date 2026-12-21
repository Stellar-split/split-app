"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type SkeletonAnimation = "pulse" | "shimmer" | "none";

const ANIMATION_CLASSES: Record<SkeletonAnimation, string> = {
  pulse: "animate-pulse motion-reduce:animate-none",
  shimmer: "skeleton-shimmer motion-reduce:animate-none",
  none: "",
};

/** SkeletonBlock — one placeholder shape. Decorative, so hidden from assistive tech. */
export function SkeletonBlock({
  className = "h-4 w-full",
  animation = "pulse",
  rounded = "rounded",
}: {
  className?: string;
  animation?: SkeletonAnimation;
  rounded?: "rounded" | "rounded-full" | "rounded-lg";
}) {
  return (
    <div
      aria-hidden="true"
      data-animation={animation}
      className={`bg-gray-200 dark:bg-gray-700 ${rounded} ${ANIMATION_CLASSES[animation]} ${className}`}
    />
  );
}

/**
 * SkeletonText — a paragraph placeholder. The last line is shorter, as real
 * text usually is. The wrapper is announced once as "busy" with `label`.
 */
export function SkeletonText({
  lines = 3,
  animation = "pulse",
  label = "Loading content",
}: {
  lines?: number;
  animation?: SkeletonAnimation;
  label?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-2">
      {Array.from({ length: lines }, (_, i) => (
        <SkeletonBlock key={i} animation={animation} className={`h-4 ${i === lines - 1 && lines > 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}

/** SkeletonCard — avatar plus two lines, the shape of most list rows in the app. */
export function SkeletonCard({ animation = "pulse", label = "Loading item" }: { animation?: SkeletonAnimation; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex items-center gap-3 p-3">
      <SkeletonBlock animation={animation} rounded="rounded-full" className="h-10 w-10 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">
        <SkeletonBlock animation={animation} className="h-4 w-1/2" />
        <SkeletonBlock animation={animation} className="h-3 w-3/4" />
      </div>
    </div>
  );
}

/** Spinner — an indeterminate loading indicator with an accessible label. */
export function Spinner({ size = "md", label = "Loading" }: { size?: "sm" | "md" | "lg"; label?: string }) {
  const dims = { sm: "h-4 w-4", md: "h-6 w-6", lg: "h-10 w-10" }[size];
  return (
    <span role="status" className="inline-flex items-center">
      <span
        aria-hidden="true"
        data-size={size}
        className={`${dims} animate-spin motion-reduce:animate-none rounded-full border-2 border-gray-300 border-t-indigo-600`}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * LoadingState — shows `fallback` while `loading`, with timing that avoids
 * flicker: nothing is shown for loads shorter than `delay`, and once the
 * fallback appears it stays for at least `minDuration` so it never flashes.
 */
export function LoadingState({
  loading,
  children,
  fallback = <Spinner />,
  delay = 200,
  minDuration = 500,
}: {
  loading: boolean;
  children: ReactNode;
  fallback?: ReactNode;
  delay?: number;
  minDuration?: number;
}) {
  const [showFallback, setShowFallback] = useState(false);
  const shownAt = useRef<number | null>(null);

  useEffect(() => {
    if (loading) {
      if (showFallback) return;
      const id = setTimeout(() => {
        shownAt.current = Date.now();
        setShowFallback(true);
      }, delay);
      return () => clearTimeout(id);
    }
    if (!showFallback) return;
    const elapsed = Date.now() - (shownAt.current ?? 0);
    const id = setTimeout(() => {
      shownAt.current = null;
      setShowFallback(false);
    }, Math.max(0, minDuration - elapsed));
    return () => clearTimeout(id);
  }, [loading, showFallback, delay, minDuration]);

  if (showFallback) return <>{fallback}</>;
  // Inside the delay window nothing is shown yet, rather than stale content.
  if (loading) return null;
  return <>{children}</>;
}
