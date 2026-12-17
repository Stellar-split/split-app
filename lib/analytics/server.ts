export interface InvoiceAnalyticsRecord {
  id: string;
  amount: number;
  status: 'paid' | 'pending' | 'overdue' | 'cancelled';
  issuedAt: string;
  paidAt?: string;
}

export interface InvoiceMetrics {
  totalInvoices: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  overdueAmount: number;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  collectionRate: number;
}

export interface InvoiceChartPoint {
  label: string;
  value: number;
}

export interface InvoiceAnalyticsDashboard {
  metrics: InvoiceMetrics;
  charts: {
    statusBreakdown: InvoiceChartPoint[];
    monthlyRevenue: InvoiceChartPoint[];
  };
}

export type InvoiceAnalyticsExportFormat = 'json' | 'csv';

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
