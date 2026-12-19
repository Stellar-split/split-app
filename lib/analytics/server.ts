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

export function computeInvoiceMetrics(records: InvoiceAnalyticsRecord[]): InvoiceMetrics {
  const metrics: InvoiceMetrics = {
    totalInvoices: records.length,
    totalAmount: 0,
    paidAmount: 0,
    pendingAmount: 0,
    overdueAmount: 0,
    paidCount: 0,
    pendingCount: 0,
    overdueCount: 0,
    collectionRate: 0,
  };

  for (const record of records) {
    const amount = Number.isFinite(record.amount) ? record.amount : 0;
    metrics.totalAmount += amount;

    switch (record.status) {
      case 'paid':
        metrics.paidAmount += amount;
        metrics.paidCount += 1;
        break;
      case 'pending':
        metrics.pendingAmount += amount;
        metrics.pendingCount += 1;
        break;
      case 'overdue':
        metrics.overdueAmount += amount;
        metrics.overdueCount += 1;
        break;
      default:
        break;
    }
  }

  metrics.collectionRate =
    metrics.totalAmount > 0 ? metrics.paidAmount / metrics.totalAmount : 0;

  return metrics;
}

export function buildInvoiceCharts(
  records: InvoiceAnalyticsRecord[]
): InvoiceAnalyticsDashboard['charts'] {
  const statusBreakdown: InvoiceChartPoint[] = [
    { label: 'paid', value: 0 },
    { label: 'pending', value: 0 },
    { label: 'overdue', value: 0 },
    { label: 'cancelled', value: 0 },
  ];
  const statusIndex = new Map(statusBreakdown.map((p, i) => [p.label, i]));
  const monthly = new Map<string, number>();

  for (const record of records) {
    const amount = Number.isFinite(record.amount) ? record.amount : 0;
    const idx = statusIndex.get(record.status);
    if (idx !== undefined) {
      statusBreakdown[idx].value += amount;
    }

    const date = record.paidAt ?? record.issuedAt;
    const month = typeof date === 'string' ? date.slice(0, 7) : '';
    if (month) {
      monthly.set(month, (monthly.get(month) ?? 0) + amount);
    }
  }

  const monthlyRevenue: InvoiceChartPoint[] = Array.from(monthly.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label, value }));

  return { statusBreakdown, monthlyRevenue };
}

export function buildInvoiceAnalyticsDashboard(
  records: InvoiceAnalyticsRecord[]
): InvoiceAnalyticsDashboard {
  return {
    metrics: computeInvoiceMetrics(records),
    charts: buildInvoiceCharts(records),
  };
}

export function exportInvoiceAnalytics(
  dashboard: InvoiceAnalyticsDashboard,
  format: InvoiceAnalyticsExportFormat = 'json'
): string {
  if (format === 'csv') {
    const rows: string[] = ['metric,value'];
    const { metrics } = dashboard;
    rows.push(`totalInvoices,${metrics.totalInvoices}`);
    rows.push(`totalAmount,${metrics.totalAmount}`);
    rows.push(`paidAmount,${metrics.paidAmount}`);
    rows.push(`pendingAmount,${metrics.pendingAmount}`);
    rows.push(`overdueAmount,${metrics.overdueAmount}`);
    rows.push(`paidCount,${metrics.paidCount}`);
    rows.push(`pendingCount,${metrics.pendingCount}`);
    rows.push(`overdueCount,${metrics.overdueCount}`);
    rows.push(`collectionRate,${metrics.collectionRate}`);
    return rows.join('\n');
  }

  return JSON.stringify(dashboard, null, 2);
}
