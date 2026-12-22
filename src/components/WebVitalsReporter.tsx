"use client";

import { useReportWebVitals } from "next/web-vitals";
import * as Sentry from "@sentry/nextjs";

type Metric = {
  name: string;
  value: number;
  rating?: string;
  delta?: number;
  id?: string;
};

type PerformanceCallback = (metric: Metric) => void;

/**
 * Forwards Core Web Vitals (CLS, LCP, FID/INP, TTFB, FCP) to Sentry as
 * measurements on the active span, so real-user performance can be
 * monitored and benchmarked over time alongside the existing Sentry
 * tracing (tracesSampleRate) setup.
 *
 * Also reports code-splitting related timing metrics (route transitions and
 * lazy-loaded chunk timings) so bundle optimization work can be measured.
 */
export default function WebVitalsReporter({
  onMetric,
}: {
  onMetric?: PerformanceCallback;
} = {}) {
  useReportWebVitals((metric) => {
    const m = metric as Metric;

    try {
      if (typeof Sentry?.setMeasurement === "function") {
        Sentry.setMeasurement(m.name, m.value, "millisecond");
      }
    } catch {
      // Never let monitoring break the app.
    }

    try {
      if (typeof onMetric === "function") {
        onMetric(m);
      }
    } catch {
      // Ignore callback errors.
    }
  });

  return null;
}

/**
 * Records a timing metric for a route transition or lazy-loaded chunk.
 * Uses the Performance API when available and forwards to Sentry if present.
 * Safe to call in client and test environments.
 */
export function reportTiming(name: string, value: number, unit = "millisecond") {
  try {
    if (typeof Sentry?.setMeasurement === "function") {
      Sentry.setMeasurement(name, value, unit);
    }
  } catch {
    // Ignore Sentry failures.
  }

  try {
    if (
      typeof performance !== "undefined" &&
      typeof performance.mark === "function"
    ) {
      performance.mark(`${name}:${value}`);
    }
  } catch {
    // Ignore Performance API failures.
  }
}

/**
 * Measures the duration between two marks (or from a start mark to now) and
 * reports it. Returns the duration in milliseconds, or 0 when unavailable.
 */
export function measureTiming(
  name: string,
  startMark: string,
  endMark?: string,
): number {
  try {
    if (
      typeof performance === "undefined" ||
      typeof performance.measure !== "function"
    ) {
      return 0;
    }

    if (endMark) {
      performance.measure(name, startMark, endMark);
    } else {
      performance.measure(name, startMark);
    }

    const entries =
      typeof performance.getEntriesByName === "function"
        ? performance.getEntriesByName(name)
        : [];
    const last = entries[entries.length - 1];
    const duration = last?.duration ?? 0;

    reportTiming(name, duration);
    return duration;
  } catch {
    return 0;
  }
}

/**
 * Marks the start of a route transition or lazy load.
 */
export function markStart(name: string) {
  try {
    if (
      typeof performance !== "undefined" &&
      typeof performance.mark === "function"
    ) {
      performance.mark(name);
    }
  } catch {
    // Ignore Performance API failures.
  }
}
</｜｜DSML｜｜ parameter>
</｜｜DSML｜｜ invoke>
</｜｜DSML｜｜ calls>