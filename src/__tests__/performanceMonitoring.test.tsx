import React, { useState } from "react";
import { render, fireEvent, screen } from "@testing-library/react";
import { createPerformanceTracker, summarize, useRenderTiming, type PerformanceTracker } from "../lib/performanceTracker";

/** A clock the test moves by hand. */
function clock() {
  let t = 0;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("Performance monitoring", () => {
  it("collects metrics and summarises them with percentiles", () => {
    const tracker = createPerformanceTracker();
    for (const v of [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]) tracker.record("api:invoices", v);
    expect(tracker.stats("api:invoices")).toEqual({ count: 10, min: 10, max: 100, avg: 55, p50: 50, p75: 80, p95: 100 });
    expect(summarize([])).toEqual({ count: 0, min: 0, max: 0, avg: 0, p50: 0, p75: 0, p95: 0 });
    expect(tracker.record("bad", Number.NaN)).toBe(false);
  });

  it("times sync and async operations, tagging failures", async () => {
    const c = clock();
    const events: { name: string; value: number; tags?: Record<string, string> }[] = [];
    const tracker = createPerformanceTracker({ now: c.now, batchSize: 1, reporter: (batch) => events.push(...batch) });

    expect(tracker.measure("parse", () => (c.advance(5), "done"))).toBe("done");
    await tracker.measure("fetch", async () => {
      c.advance(120);
      return 1;
    });
    await expect(
      tracker.measure("submit", async () => {
        c.advance(40);
        throw new Error("rejected");
      }),
    ).rejects.toThrow("rejected");

    const end = tracker.start("checkout", { step: "review" });
    c.advance(300);
    expect(end()).toBe(300);
    expect(end()).toBe(0); // ending twice records once

    expect(events.map(({ name, value, tags }) => [name, value, tags])).toEqual([
      ["parse", 5, { outcome: "ok" }],
      ["fetch", 120, { outcome: "ok" }],
      ["submit", 40, { outcome: "error" }],
      ["checkout", 300, { step: "review" }],
    ]);
  });

  it("checks metrics against budgets and recommends optimisations, worst first", () => {
    const tracker = createPerformanceTracker({
      budgets: { "api:invoices": { good: 200, poor: 800, hint: "Paginate the invoice list." } },
    });
    [100, 150, 180, 190].forEach((v) => tracker.record("api:invoices", v));
    [5000, 4800, 5200, 4900].forEach((v) => tracker.record("LCP", v));
    [0.15, 0.12, 0.2, 0.18].forEach((v) => tracker.record("CLS", v));
    tracker.record("custom", 1);

    const report = tracker.report();
    expect(report.map((r) => [r.name, r.status])).toEqual([
      ["LCP", "poor"],
      ["CLS", "needs-improvement"],
      ["api:invoices", "good"],
      ["custom", "no-budget"],
    ]);
    expect(report[0].recommendation).toMatch(/Preload the largest image/);
    expect(report[2].recommendation).toBeUndefined();
  });

  it("keeps overhead bounded with sampling, a sample cap, and batched reporting", () => {
    const rolls = [0.1, 0.9, 0.3, 0.7];
    let i = 0;
    const batches: number[] = [];
    const tracker = createPerformanceTracker({
      sampleRate: 0.5,
      random: () => rolls[i++ % rolls.length],
      maxSamples: 3,
      batchSize: 2,
      reporter: (batch) => batches.push(batch.length),
    });

    const kept = [1, 2, 3, 4, 5, 6, 7, 8].map((v) => tracker.record("m", v));
    expect(kept).toEqual([true, false, true, false, true, false, true, false]);
    expect(tracker.stats("m")).toMatchObject({ count: 3, min: 3, max: 7 }); // oldest dropped
    expect(batches).toEqual([2, 2]); // sent every two events, not one call per event

    tracker.record("m", 9); // 0.1 → kept
    expect(tracker.pending()).toBe(1);
    expect(tracker.flush()).toBe(1);
    expect(batches).toEqual([2, 2, 1]);
  });

  it("feeds Web Vitals from the existing collector into the tracker", () => {
    // Drive the real collector: navigation timing gives TTFB, a paint observer gives FCP.
    const observers: { cb: (list: { getEntries: () => unknown[] }) => void; type?: string }[] = [];
    class FakeObserver {
      type?: string;
      constructor(public cb: (list: { getEntries: () => unknown[] }) => void) {
        observers.push(this);
      }
      observe(opts: { type: string }) {
        this.type = opts.type;
      }
      disconnect() {}
    }
    const original = { PO: (global as { PerformanceObserver?: unknown }).PerformanceObserver, get: performance.getEntriesByType };
    (global as { PerformanceObserver?: unknown }).PerformanceObserver = FakeObserver;
    performance.getEntriesByType = ((type: string) =>
      type === "navigation" ? [{ requestStart: 100, responseStart: 350 }] : []) as typeof performance.getEntriesByType;

    try {
      jest.isolateModules(() => {
        const monitoring = require("../lib/performanceMonitoring");
        const { createPerformanceTracker: create } = require("../lib/performanceTracker");
        const tracker = create();
        const unsubscribe = tracker.connectWebVitals();

        monitoring.initPerformanceMonitoring();
        observers.find((o) => o.type === "paint")!.cb({ getEntries: () => [{ name: "first-contentful-paint", startTime: 900 }] });

        expect(tracker.stats("TTFB")).toMatchObject({ count: 1, max: 250 });
        expect(tracker.stats("FCP")).toMatchObject({ count: 1, max: 900 });
        expect(tracker.report().find((r: { name: string }) => r.name === "FCP").status).toBe("good");

        unsubscribe();
        observers.find((o) => o.type === "paint")!.cb({ getEntries: () => [{ name: "first-contentful-paint", startTime: 950 }] });
        expect(tracker.stats("FCP").count).toBe(1); // no longer subscribed
      });
    } finally {
      (global as { PerformanceObserver?: unknown }).PerformanceObserver = original.PO;
      performance.getEntriesByType = original.get;
    }
  });

  it("tracks a component's first render time and counts re-renders", () => {
    const c = clock();
    const tracker: PerformanceTracker = createPerformanceTracker({ now: c.now });
    function Widget() {
      const [n, setN] = useState(0);
      useRenderTiming("Widget", tracker);
      c.advance(12);
      return <button onClick={() => setN(n + 1)}>clicked {n}</button>;
    }
    render(<Widget />);
    expect(tracker.stats("render:Widget")).toMatchObject({ count: 1, max: 12 });

    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByRole("button"));
    expect(tracker.stats("rerender:Widget").count).toBe(2);
    expect(tracker.stats("render:Widget").count).toBe(1);
  });
});
