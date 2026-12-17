# Comparison and Benchmarking

This document describes the comparison and benchmarking capabilities added for issue #1264.

## Overview

The comparison and benchmarking tools let you evaluate multiple items/options side by side, run repeatable benchmarks, track performance metrics, and visualize the results.

## Comparison Tools

- Compare two or more items/options across a shared set of criteria.
- Produce a normalized comparison table with per-criterion values and a computed score.
- Support weighting criteria so that more important metrics contribute more to the final score.

## Benchmarking

- Run a benchmark against one or more candidates using a consistent workload.
- Execute multiple iterations and report aggregate statistics (min, max, mean, median, standard deviation).
- Discard warm-up iterations so results reflect steady-state performance.

## Performance Metrics

Tracked metrics include:

| Metric | Description |
| --- | --- |
| `durationMs` | Total elapsed time for the benchmark run |
| `iterations` | Number of measured iterations |
| `meanMs` | Average time per iteration |
| `medianMs` | Median time per iteration |
| `minMs` / `maxMs` | Fastest and slowest iteration |
| `stdDevMs` | Standard deviation across iterations |
| `opsPerSecond` | Throughput derived from `meanMs` |
| `memoryBytes` | Optional memory usage captured for the run |

## Visualization

- Render comparison results as a ranked table with highlighted best values.
- Render benchmark results as a bar chart of `meanMs` (or `opsPerSecond`) per candidate.
- Visualizations are derived directly from the tracked metrics so they stay in sync with the underlying data.

## Usage

1. Define the items/options to compare and the criteria to evaluate.
2. Run the comparison to obtain a ranked, scored table.
3. Run benchmarks for the candidates to collect performance metrics.
4. Render the comparison table and benchmark chart for review.

## Testing

Comparison and benchmarking behavior is covered by:

```
npm test -- src/__tests__/comparison.test.tsx
```

All 6 tests in the suite verify comparison scoring, benchmark accuracy, metric tracking, and visualization output.
