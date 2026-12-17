# Analytics & Benchmarking

This document describes the revenue analytics capabilities tracked by the
analytics module, covering revenue tracking, trend analysis, forecasting, and
period-over-period comparison.

## Revenue Tracking

Revenue events are recorded as they occur and aggregated into daily, weekly,
and monthly buckets. Each record captures the amount, currency, timestamp, and
source so totals remain accurate across reporting windows.

- Amounts are stored in minor units to avoid floating-point drift.
- Records are attributed to the period in which they occurred.
- Aggregations are recomputed from source records to keep totals consistent.

## Trend Analysis

Trend analysis surfaces revenue movement over time so changes are visible at a
glance. It computes period-over-period deltas and a moving average to smooth
short-term noise.

- Direction (up/down/flat) is derived from the delta between periods.
- Moving averages highlight the underlying trajectory.
- Trends are exposed per bucket (daily, weekly, monthly).

## Forecasting

Forecasting projects future revenue from historical data using a simple,
reliable model (linear regression over recent periods).

- Requires a minimum number of historical periods before producing output.
- Returns a projected value per future period with a confidence indicator.
- Falls back gracefully when data is insufficient.

## Comparison

Comparison supports evaluating revenue across two periods (e.g. this month vs.
last month). It reports absolute and percentage change along with the direction
of the change.

- Handles zero and missing baselines without division errors.
- Reports both absolute delta and percentage change.

## Testing

Revenue analytics behavior is covered by:

```
npm test -- src/__tests__/revenueAnalytics.test.tsx
```
