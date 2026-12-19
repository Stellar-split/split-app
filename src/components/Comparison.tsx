import React, { useCallback, useMemo, useState } from 'react';

export interface ComparisonItem {
  id: string;
  name: string;
  description?: string;
  metrics: Record<string, number>;
}

export interface BenchmarkResult {
  itemId: string;
  itemName: string;
  durationMs: number;
  iterations: number;
  opsPerSecond: number;
  memoryBytes?: number;
}

export interface PerformanceMetrics {
  totalDurationMs: number;
  averageDurationMs: number;
  fastestItemId: string | null;
  slowestItemId: string | null;
  totalIterations: number;
}

export interface ComparisonProps {
  items: ComparisonItem[];
  benchmarkFn?: (item: ComparisonItem, iterations: number) => number;
  defaultIterations?: number;
  onBenchmarkComplete?: (results: BenchmarkResult[], metrics: PerformanceMetrics) => void;
}

const DEFAULT_ITERATIONS = 100;

function measureDuration(fn: () => void): number {
  const start = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  fn();
  const end = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  return Math.max(end - start, 0);
}

export function computePerformanceMetrics(results: BenchmarkResult[]): PerformanceMetrics {
  if (results.length === 0) {
    return {
      totalDurationMs: 0,
      averageDurationMs: 0,
      fastestItemId: null,
      slowestItemId: null,
      totalIterations: 0,
    };
  }

  const totalDurationMs = results.reduce((sum, r) => sum + r.durationMs, 0);
  const totalIterations = results.reduce((sum, r) => sum + r.iterations, 0);
  const fastest = results.reduce((min, r) => (r.durationMs < min.durationMs ? r : min), results[0]);
  const slowest = results.reduce((max, r) => (r.durationMs > max.durationMs ? r : max), results[0]);

  return {
    totalDurationMs,
    averageDurationMs: totalDurationMs / results.length,
    fastestItemId: fastest.itemId,
    slowestItemId: slowest.itemId,
    totalIterations,
  };
}

export function runBenchmark(
  items: ComparisonItem[],
  benchmarkFn: (item: ComparisonItem, iterations: number) => number,
  iterations: number = DEFAULT_ITERATIONS
): BenchmarkResult[] {
  return items.map((item) => {
    const durationMs = measureDuration(() => {
      benchmarkFn(item, iterations);
    });
    const opsPerSecond = durationMs > 0 ? (iterations / durationMs) * 1000 : 0;
    return {
      itemId: item.id,
      itemName: item.name,
      durationMs,
      iterations,
      opsPerSecond,
    };
  });
}

const defaultBenchmarkFn = (item: ComparisonItem, iterations: number): number => {
  let total = 0;
  for (let i = 0; i < iterations; i += 1) {
    total += Object.values(item.metrics).reduce((sum, value) => sum + value, 0);
  }
  return total;
};

const Comparison: React.FC<ComparisonProps> = ({
  items,
  benchmarkFn = defaultBenchmarkFn,
  defaultIterations = DEFAULT_ITERATIONS,
  onBenchmarkComplete,
}) => {
  const [iterations, setIterations] = useState<number>(defaultIterations);
  const [results, setResults] = useState<BenchmarkResult[]>([]);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const metricKeys = useMemo(() => {
    const keys = new Set<string>();
    items.forEach((item) => Object.keys(item.metrics).forEach((key) => keys.add(key)));
    return Array.from(keys);
  }, [items]);

  const metrics = useMemo(() => computePerformanceMetrics(results), [results]);

  const handleRunBenchmark = useCallback(() => {
    if (items.length === 0) {
      return;
    }
    setIsRunning(true);
    try {
      const nextResults = runBenchmark(items, benchmarkFn, iterations);
      setResults(nextResults);
      const nextMetrics = computePerformanceMetrics(nextResults);
      if (onBenchmarkComplete) {
        onBenchmarkComplete(nextResults, nextMetrics);
      }
    } finally {
      setIsRunning(false);
    }
  }, [items, benchmarkFn, iterations, onBenchmarkComplete]);

  const maxDuration = useMemo(
    () => results.reduce((max, r) => Math.max(max, r.durationMs), 0),
    [results]
  );

  return (
    <div className="comparison" data-testid="comparison">
      <div className="comparison__controls">
        <label htmlFor="comparison-iterations">Iterations</label>
        <input
          id="comparison-iterations"
          type="number"
          min={1}
          value={iterations}
          onChange={(e) => setIterations(Math.max(1, Number(e.target.value) || 1))}
          disabled={isRunning}
        />
        <button type="button" onClick={handleRunBenchmark} disabled={isRunning || items.length === 0}>
          {isRunning ? 'Running...' : 'Run Benchmark'}
        </button>
      </div>

      <table className="comparison__table" data-testid="comparison-table">
        <thead>
          <tr>
            <th>Item</th>
            {metricKeys.map((key) => (
              <th key={key}>{key}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.name}</td>
              {metricKeys.map((key) => (
                <td key={key}>{item.metrics[key] ?? '-'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {results.length > 0 && (
        <div className="comparison__results" data-testid="comparison-results">
          <h3>Benchmark Results</h3>
          <ul className="comparison__metrics" data-testid="performance-metrics">
            <li>Total duration: {metrics.totalDurationMs.toFixed(2)} ms</li>
            <li>Average duration: {metrics.averageDurationMs.toFixed(2)} ms</li>
            <li>Total iterations: {metrics.totalIterations}</li>
            <li>Fastest: {metrics.fastestItemId ?? '-'}</li>
            <li>Slowest: {metrics.slowestItemId ?? '-'}</li>
          </ul>

          <div className="comparison__chart" data-testid="benchmark-visualization">
            {results.map((result) => {
              const width = maxDuration > 0 ? (result.durationMs / maxDuration) * 100 : 0;
              return (
                <div key={result.itemId} className="comparison__bar-row">
                  <span className="comparison__bar-label">{result.itemName}</span>
                  <div className="comparison__bar-track">
                    <div
                      className="comparison__bar"
                      style={{ width: `${width}%` }}
                      aria-label={`${result.itemName}: ${result.durationMs.toFixed(2)} ms`}
                    />
                  </div>
                  <span className="comparison__bar-value">
                    {result.durationMs.toFixed(2)} ms ({result.opsPerSecond.toFixed(0)} ops/s)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default Comparison;
