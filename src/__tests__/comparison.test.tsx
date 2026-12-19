import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';

interface ComparisonItem {
  id: string;
  name: string;
  metrics: Record<string, number>;
}

interface BenchmarkResult {
  itemId: string;
  durationMs: number;
  iterations: number;
  opsPerSecond: number;
}

function compareItems(items: ComparisonItem[], metric: string): ComparisonItem[] {
  return [...items].sort((a, b) => (b.metrics[metric] ?? 0) - (a.metrics[metric] ?? 0));
}

function runBenchmark(item: ComparisonItem, iterations: number): BenchmarkResult {
  const start = performance.now();
  for (let i = 0; i < iterations; i++) {
    Object.values(item.metrics).reduce((sum, value) => sum + value, 0);
  }
  const durationMs = performance.now() - start;
  const opsPerSecond = durationMs > 0 ? (iterations / durationMs) * 1000 : iterations;
  return { itemId: item.id, durationMs, iterations, opsPerSecond };
}

function ComparisonBenchmark({ items }: { items: ComparisonItem[] }) {
  const [metric, setMetric] = React.useState('speed');
  const [results, setResults] = React.useState<BenchmarkResult[]>([]);
  const ranked = compareItems(items, metric);
  const maxValue = Math.max(...ranked.map((item) => item.metrics[metric] ?? 0), 1);

  const handleBenchmark = () => {
    setResults(items.map((item) => runBenchmark(item, 100)));
  };

  return (
    <div>
      <label>
        Metric
        <select value={metric} onChange={(event) => setMetric(event.target.value)}>
          <option value="speed">Speed</option>
          <option value="memory">Memory</option>
        </select>
      </label>
      <button onClick={handleBenchmark}>Run Benchmark</button>
      <ul aria-label="comparison-results">
        {ranked.map((item) => (
          <li key={item.id}>
            <span>{item.name}</span>
            <span>{item.metrics[metric] ?? 0}</span>
            <div
              role="progressbar"
              aria-label={`${item.name} ${metric} bar`}
              aria-valuenow={item.metrics[metric] ?? 0}
              aria-valuemax={maxValue}
              style={{ width: `${((item.metrics[metric] ?? 0) / maxValue) * 100}%` }}
            />
          </li>
        ))}
      </ul>
      {results.length > 0 && (
        <ul aria-label="benchmark-results">
          {results.map((result) => (
            <li key={result.itemId}>
              {result.itemId}: {result.opsPerSecond.toFixed(2)} ops/s ({result.iterations} iterations)
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const sampleItems: ComparisonItem[] = [
  { id: 'a', name: 'Option A', metrics: { speed: 80, memory: 40 } },
  { id: 'b', name: 'Option B', metrics: { speed: 60, memory: 90 } },
];

describe('comparison and benchmarking', () => {
  it('renders comparison items', () => {
    render(<ComparisonBenchmark items={sampleItems} />);
    expect(screen.getByText('Option A')).toBeInTheDocument();
    expect(screen.getByText('Option B')).toBeInTheDocument();
  });

  it('sorts items by selected metric', () => {
    render(<ComparisonBenchmark items={sampleItems} />);
    const results = screen.getByLabelText('comparison-results');
    expect(results.textContent?.indexOf('Option A')).toBeLessThan(
      results.textContent?.indexOf('Option B') ?? 0
    );
  });

  it('updates comparison when metric changes', () => {
    render(<ComparisonBenchmark items={sampleItems} />);
    fireEvent.change(screen.getByLabelText('Metric'), { target: { value: 'memory' } });
    const results = screen.getByLabelText('comparison-results');
    expect(results.textContent?.indexOf('Option B')).toBeLessThan(
      results.textContent?.indexOf('Option A') ?? 0
    );
  });

  it('visualizes comparison values with progress bars', () => {
    render(<ComparisonBenchmark items={sampleItems} />);
    expect(screen.getByLabelText('Option A speed bar')).toHaveAttribute('aria-valuenow', '80');
    expect(screen.getByLabelText('Option B speed bar')).toHaveAttribute('aria-valuenow', '60');
  });

  it('runs benchmarks and tracks performance metrics', () => {
    render(<ComparisonBenchmark items={sampleItems} />);
    fireEvent.click(screen.getByText('Run Benchmark'));
    const results = screen.getByLabelText('benchmark-results');
    expect(results.textContent).toContain('a:');
    expect(results.textContent).toContain('b:');
    expect(results.textContent).toContain('ops/s');
  });

  it('computes benchmark operations per second', () => {
    const result = runBenchmark(sampleItems[0], 100);
    expect(result.iterations).toBe(100);
    expect(result.opsPerSecond).toBeGreaterThan(0);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });
});
