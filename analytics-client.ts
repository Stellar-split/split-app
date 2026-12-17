/**
 * Analytics client provider — loaded dynamically only after consent is granted.
 * Intentionally minimal to keep the main bundle lean.
 */

export interface AnalyticsClient {
  init: (options: { dsn?: string; sampleRate?: number }) => void;
  track: (event: string, properties?: Record<string, unknown>) => void;
  flush: () => void;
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

export interface InvoiceAnalyticsRecord {
  invoiceId: string;
  amount: number;
  status: 'paid' | 'pending' | 'overdue' | 'draft';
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
  averageInvoiceAmount: number;
}

export interface InvoiceChartPoint {
  label: string;
  value: number;
}

export interface InvoiceChartWidget {
  id: string;
  title: string;
  type: 'bar' | 'line' | 'pie';
  data: InvoiceChartPoint[];
}

export interface InvoiceAnalyticsDashboard {
  metrics: InvoiceMetrics;
  charts: InvoiceChartWidget[];
  records: InvoiceAnalyticsRecord[];
}

export type InvoiceAnalyticsExportFormat = 'json' | 'csv';

export function computeInvoiceMetrics(records: InvoiceAnalyticsRecord[]): InvoiceMetrics {
  const totalInvoices = records.length;
  let totalAmount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  let overdueAmount = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;

  for (const record of records) {
    const amount = Number.isFinite(record.amount) ? record.amount : 0;
    totalAmount += amount;
    switch (record.status) {
      case 'paid':
        paidAmount += amount;
        paidCount += 1;
        break;
      case 'pending':
        pendingAmount += amount;
        pendingCount += 1;
        break;
      case 'overdue':
        overdueAmount += amount;
        overdueCount += 1;
        break;
      default:
        break;
    }
  }

  const billableCount = paidCount + pendingCount + overdueCount;
  const collectionRate = billableCount > 0 ? paidCount / billableCount : 0;
  const averageInvoiceAmount = totalInvoices > 0 ? totalAmount / totalInvoices : 0;

  return {
    totalInvoices,
    totalAmount,
    paidAmount,
    pendingAmount,
    overdueAmount,
    paidCount,
    pendingCount,
    overdueCount,
    collectionRate,
    averageInvoiceAmount,
  };
}

export function buildInvoiceChartWidgets(records: InvoiceAnalyticsRecord[]): InvoiceChartWidget[] {
  const metrics = computeInvoiceMetrics(records);

  const statusChart: InvoiceChartWidget = {
    id: 'invoice-status',
    title: 'Invoice Status',
    type: 'pie',
    data: [
      { label: 'Paid', value: metrics.paidAmount },
      { label: 'Pending', value: metrics.pendingAmount },
      { label: 'Overdue', value: metrics.overdueAmount },
    ],
  };

  const monthlyTotals = new Map<string, number>();
  for (const record of records) {
    const date = new Date(record.issuedAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthlyTotals.set(key, (monthlyTotals.get(key) ?? 0) + (Number.isFinite(record.amount) ? record.amount : 0));
  }

  const revenueChart: InvoiceChartWidget = {
    id: 'invoice-revenue',
    title: 'Invoice Revenue by Month',
    type: 'bar',
    data: Array.from(monthlyTotals.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([label, value]) => ({ label, value })),
  };

  return [statusChart, revenueChart];
}

export function buildInvoiceAnalyticsDashboard(
  records: InvoiceAnalyticsRecord[],
): InvoiceAnalyticsDashboard {
  return {
    metrics: computeInvoiceMetrics(records),
    charts: buildInvoiceChartWidgets(records),
    records,
  };
}

export function exportInvoiceAnalytics(
  dashboard: InvoiceAnalyticsDashboard,
  format: InvoiceAnalyticsExportFormat = 'json',
): string {
  if (format === 'csv') {
    const header = 'invoiceId,amount,status,issuedAt,paidAt';
    const rows = dashboard.records.map((record) =>
      [record.invoiceId, record.amount, record.status, record.issuedAt, record.paidAt ?? '']
        .map((value) => {
          const text = String(value);
          return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        })
        .join(','),
    );
    return [header, ...rows].join('\n');
  }

  return JSON.stringify(dashboard, null, 2);
}
