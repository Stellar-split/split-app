/**
 * Analytics client provider — loaded dynamically only after consent is granted.
 * Intentionally minimal to keep the main bundle lean.
 */

export interface AnalyticsClient {
  init: (options: { dsn?: string; sampleRate?: number }) => void;
  track: (event: string, properties?: Record<string, unknown>) => void;
  flush: () => void;
}

export interface RevenueRecord {
  amount: number;
  currency?: string;
  timestamp: number;
  source?: string;
}

export interface RevenueTrend {
  direction: 'up' | 'down' | 'flat';
  changePercent: number;
  points: Array<{ timestamp: number; amount: number }>;
}

export interface RevenueForecast {
  predictedTotal: number;
  confidence: number;
  horizon: number;
}

export interface RevenueComparison {
  current: number;
  previous: number;
  delta: number;
  deltaPercent: number;
}

export interface RevenueAnalytics {
  trackRevenue: (record: RevenueRecord) => void;
  getRecords: () => RevenueRecord[];
  getTrend: (windowMs?: number) => RevenueTrend;
  forecast: (horizon?: number) => RevenueForecast;
  compare: (currentRange: [number, number], previousRange: [number, number]) => RevenueComparison;
}

export function createAnalyticsClient(): AnalyticsClient {
  return {
    init() {
      // No-op in stub implementation
    },
    track() {
      // No-op in stub implementation
    },
    flush() {
      // No-op in stub implementation
    },
  };
}

export function createRevenueAnalytics(): RevenueAnalytics {
  const records: RevenueRecord[] = [];

  const sumInRange = (start: number, end: number): number =>
    records
      .filter((r) => r.timestamp >= start && r.timestamp <= end)
      .reduce((acc, r) => acc + r.amount, 0);

  return {
    trackRevenue(record) {
      if (!Number.isFinite(record.amount)) return;
      records.push({ ...record, timestamp: record.timestamp ?? Date.now() });
    },
    getRecords() {
      return [...records];
    },
    getTrend(windowMs = 30 * 24 * 60 * 60 * 1000) {
      const now = Date.now();
      const start = now - windowMs;
      const points = records
        .filter((r) => r.timestamp >= start)
        .sort((a, b) => a.timestamp - b.timestamp)
        .map((r) => ({ timestamp: r.timestamp, amount: r.amount }));

      if (points.length < 2) {
        return { direction: 'flat', changePercent: 0, points };
      }

      const first = points[0].amount;
      const last = points[points.length - 1].amount;
      const changePercent = first === 0 ? 0 : ((last - first) / Math.abs(first)) * 100;
      const direction = changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'flat';
      return { direction, changePercent, points };
    },
    forecast(horizon = 30) {
      if (records.length === 0) {
        return { predictedTotal: 0, confidence: 0, horizon };
      }
      const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
      const total = sorted.reduce((acc, r) => acc + r.amount, 0);
      const spanMs = Math.max(sorted[sorted.length - 1].timestamp - sorted[0].timestamp, 1);
      const perDay = total / (spanMs / (24 * 60 * 60 * 1000));
      const predictedTotal = perDay * horizon;
      const confidence = Math.min(1, sorted.length / 30);
      return { predictedTotal, confidence, horizon };
    },
    compare(currentRange, previousRange) {
      const current = sumInRange(currentRange[0], currentRange[1]);
      const previous = sumInRange(previousRange[0], previousRange[1]);
      const delta = current - previous;
      const deltaPercent = previous === 0 ? 0 : (delta / Math.abs(previous)) * 100;
      return { current, previous, delta, deltaPercent };
    },
  };
}
