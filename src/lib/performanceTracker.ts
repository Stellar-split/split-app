"use client";

/**
 * Custom performance tracking on top of the Core Web Vitals collector in
 * `performanceMonitoring.ts`: time any operation, keep bounded per-metric
 * samples, summarise them (percentiles), check them against budgets with
 * optimisation hints, and ship them to a reporter in batches.
 */

import { useEffect, useRef } from "react";
import { PERFORMANCE_BUDGETS, onPerformanceMetric, type MetricName } from "./performanceMonitoring";

export interface MetricEvent {
  name: string;
  value: number;
  at: number;
  tags?: Record<string, string>;
}

export interface MetricStats {
  count: number;
  min: number;
  max: number;
  avg: number;
  p50: number;
  p75: number;
  p95: number;
}

export interface Budget {
  /** p75 at or below this is "good". */
  good: number;
  /** p75 above this is "poor". */
  poor: number;
  /** Shown in the report when the metric is over budget. */
  hint?: string;
}

export interface MetricReport {
  name: string;
  stats: MetricStats;
  status: "good" | "needs-improvement" | "poor" | "no-budget";
  recommendation?: string;
}

export interface TrackerOptions {
  /** Fraction of events kept, 0-1. Defaults to 1. Lowers overhead on busy pages. */
  sampleRate?: number;
  /** Samples kept per metric; the oldest are dropped. Defaults to 200. */
  maxSamples?: number;
  /** Events sent per reporter call. Defaults to 20. */
  batchSize?: number;
  budgets?: Record<string, Budget>;
  reporter?: (events: MetricEvent[]) => void;
  now?: () => number;
  random?: () => number;
}

const WEB_VITAL_HINTS: Record<MetricName, string> = {
  LCP: "Preload the largest image or font and cut render-blocking scripts.",
  CLS: "Reserve space for images, embeds and late-loading banners.",
  INP: "Break up long tasks and defer non-urgent work after input.",
  FCP: "Inline critical CSS and reduce server response time.",
  TTFB: "Cache responses at the edge and reduce server work per request.",
};

/** Budgets for the Web Vitals, from the collector's own thresholds. */
export const WEB_VITAL_BUDGETS: Record<string, Budget> = Object.fromEntries(
  (Object.keys(PERFORMANCE_BUDGETS) as MetricName[]).map((name) => [name, { ...PERFORMANCE_BUDGETS[name], hint: WEB_VITAL_HINTS[name] }]),
);

/** Nearest-rank percentile of an ascending list. */
function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

export function summarize(values: number[]): MetricStats {
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((s, v) => s + v, 0);
  return {
    count: sorted.length,
    min: sorted[0] ?? 0,
    max: sorted[sorted.length - 1] ?? 0,
    avg: sorted.length ? sum / sorted.length : 0,
    p50: percentile(sorted, 50),
    p75: percentile(sorted, 75),
    p95: percentile(sorted, 95),
  };
}

export function createPerformanceTracker(options: TrackerOptions = {}) {
  const {
    sampleRate = 1,
    maxSamples = 200,
    batchSize = 20,
    reporter,
    now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
    random = Math.random,
  } = options;
  const budgets: Record<string, Budget> = { ...WEB_VITAL_BUDGETS, ...options.budgets };
  const samples = new Map<string, number[]>();
  let queue: MetricEvent[] = [];

  function flush(): number {
    if (queue.length === 0 || !reporter) return 0;
    const sent = queue;
    queue = [];
    for (let i = 0; i < sent.length; i += batchSize) reporter(sent.slice(i, i + batchSize));
    return sent.length;
  }

  function record(name: string, value: number, tags?: Record<string, string>): boolean {
    if (!Number.isFinite(value) || random() >= sampleRate) return false;
    const list = samples.get(name) ?? [];
    list.push(value);
    if (list.length > maxSamples) list.splice(0, list.length - maxSamples);
    samples.set(name, list);
    if (reporter) {
      queue.push({ name, value, at: Date.now(), ...(tags ? { tags } : {}) });
      if (queue.length >= batchSize) flush();
    }
    return true;
  }

  /** Starts a timer; call the returned function when the operation ends. */
  function start(name: string, tags?: Record<string, string>) {
    const begin = now();
    let done = false;
    return (extra?: Record<string, string>) => {
      if (done) return 0;
      done = true;
      const duration = now() - begin;
      record(name, duration, { ...tags, ...extra });
      return duration;
    };
  }

  /** Times `fn` (sync or async). Failures are recorded with `outcome: "error"` and rethrown. */
  function measure<T>(name: string, fn: () => T): T {
    const end = start(name);
    let result: T;
    try {
      result = fn();
    } catch (error) {
      end({ outcome: "error" });
      throw error;
    }
    if (result && typeof (result as { then?: unknown }).then === "function") {
      return (result as unknown as Promise<unknown>).then(
        (value) => {
          end({ outcome: "ok" });
          return value;
        },
        (error) => {
          end({ outcome: "error" });
          throw error;
        },
      ) as T;
    }
    end({ outcome: "ok" });
    return result;
  }

  function stats(name: string): MetricStats {
    return summarize(samples.get(name) ?? []);
  }

  /** Every metric with its stats, budget status and, when over budget, a hint. Worst first. */
  function report(): MetricReport[] {
    const order = { poor: 0, "needs-improvement": 1, good: 2, "no-budget": 3 };
    return [...samples.keys()]
      .map((name): MetricReport => {
        const s = stats(name);
        const budget = budgets[name];
        if (!budget) return { name, stats: s, status: "no-budget" };
        const status = s.p75 <= budget.good ? "good" : s.p75 <= budget.poor ? "needs-improvement" : "poor";
        return {
          name,
          stats: s,
          status,
          ...(status !== "good" ? { recommendation: budget.hint ?? `Bring p75 of ${name} under ${budget.good}.` } : {}),
        };
      })
      .sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  }

  /** Feeds Web Vitals from the existing collector into this tracker. Returns an unsubscribe. */
  function connectWebVitals() {
    return onPerformanceMetric((metric) => {
      record(metric.name, metric.value, { path: metric.path });
    });
  }

  function reset() {
    samples.clear();
    queue = [];
  }

  return { record, start, measure, stats, report, flush, connectWebVitals, reset, pending: () => queue.length };
}

export type PerformanceTracker = ReturnType<typeof createPerformanceTracker>;

/**
 * Records how long a component takes from first render to its first commit
 * (as `render:<name>`), and how often it re-renders (`rerender:<name>` count
 * is the number of samples).
 */
export function useRenderTiming(name: string, tracker: PerformanceTracker) {
  const end = useRef<ReturnType<PerformanceTracker["start"]> | null>(null);
  const mounted = useRef(false);
  if (!end.current && !mounted.current) end.current = tracker.start(`render:${name}`);

  useEffect(() => {
    if (mounted.current) tracker.record(`rerender:${name}`, 1);
    else {
      mounted.current = true;
      end.current?.();
      end.current = null;
    }
  });
}
