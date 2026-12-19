export interface RevenueRecord {
  amount: number;
  currency?: string;
  timestamp: Date | string | number;
  source?: string;
}

export interface RevenueTrend {
  direction: 'up' | 'down' | 'flat';
  changePercent: number;
  periodCount: number;
}

export interface RevenueForecast {
  predicted: number;
  confidence: number;
  method: 'linear-regression' | 'moving-average';
}

export interface RevenueComparison {
  current: number;
  previous: number;
  difference: number;
  percentChange: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toTimestamp(value: Date | string | number): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  return new Date(value).getTime();
}

function normalizeRecords(records: RevenueRecord[]): RevenueRecord[] {
  return records
    .filter((r) => Number.isFinite(r.amount))
    .map((r) => ({ ...r, timestamp: toTimestamp(r.timestamp) }))
    .sort((a, b) => toTimestamp(a.timestamp) - toTimestamp(b.timestamp));
}

export function trackRevenue(records: RevenueRecord[]): number {
  return normalizeRecords(records).reduce((sum, r) => sum + r.amount, 0);
}

export function analyzeRevenueTrend(records: RevenueRecord[]): RevenueTrend {
  const normalized = normalizeRecords(records);
  if (normalized.length < 2) {
    return { direction: 'flat', changePercent: 0, periodCount: normalized.length };
  }
  const mid = Math.floor(normalized.length / 2);
  const firstHalf = normalized.slice(0, mid).reduce((s, r) => s + r.amount, 0);
  const secondHalf = normalized.slice(mid).reduce((s, r) => s + r.amount, 0);
  const changePercent = firstHalf === 0 ? (secondHalf > 0 ? 100 : 0) : ((secondHalf - firstHalf) / Math.abs(firstHalf)) * 100;
  const direction: RevenueTrend['direction'] = changePercent > 0 ? 'up' : changePercent < 0 ? 'down' : 'flat';
  return { direction, changePercent, periodCount: normalized.length };
}

export function forecastRevenue(records: RevenueRecord[], periodsAhead = 1): RevenueForecast {
  const normalized = normalizeRecords(records);
  if (normalized.length === 0) {
    return { predicted: 0, confidence: 0, method: 'moving-average' };
  }
  if (normalized.length < 3) {
    const avg = normalized.reduce((s, r) => s + r.amount, 0) / normalized.length;
    return { predicted: avg * periodsAhead, confidence: 0.5, method: 'moving-average' };
  }
  const n = normalized.length;
  const xs = normalized.map((_, i) => i);
  const ys = normalized.map((r) => r.amount);
  const meanX = xs.reduce((s, x) => s + x, 0) / n;
  const meanY = ys.reduce((s, y) => s + y, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (xs[i] - meanX) * (ys[i] - meanY);
    denominator += (xs[i] - meanX) ** 2;
  }
  const slope = denominator === 0 ? 0 : numerator / denominator;
  const intercept = meanY - slope * meanX;
  const predicted = intercept + slope * (n - 1 + periodsAhead);
  const confidence = Math.min(1, Math.max(0, 1 - 1 / n));
  return { predicted, confidence, method: 'linear-regression' };
}

export function compareRevenue(
  current: RevenueRecord[],
  previous: RevenueRecord[],
): RevenueComparison {
  const currentTotal = trackRevenue(current);
  const previousTotal = trackRevenue(previous);
  const difference = currentTotal - previousTotal;
  const percentChange = previousTotal === 0
    ? (currentTotal > 0 ? 100 : 0)
    : (difference / Math.abs(previousTotal)) * 100;
  return { current: currentTotal, previous: previousTotal, difference, percentChange };
}

export async function initAnalytics(config: any): Promise<void> {}
