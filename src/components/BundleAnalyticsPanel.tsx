import React, { useMemo } from 'react';
import type { InvoiceBundle } from '@/lib/bundles';

interface BundleAnalyticsPanelProps {
  bundles: InvoiceBundle[];
  className?: string;
  /** Optional size thresholds (in KB) used to flag bundles as warning/critical. */
  sizeThresholds?: BundleSizeThresholds;
}

export interface BundleSizeThresholds {
  warning: number;
  critical: number;
}

export interface BundleSizeMetrics {
  bundleId: string;
  name: string;
  /** Estimated size of the bundle in kilobytes. */
  sizeKb: number;
  invoiceCount: number;
  /** Average size per invoice in kilobytes. */
  averageSizeKb: number;
  /** Percentage of the total size across all bundles (0-1). */
  shareOfTotal: number;
  severity: 'ok' | 'warning' | 'critical';
  hints: string[];
}

const DEFAULT_SIZE_THRESHOLDS: BundleSizeThresholds = {
  warning: 500,
  critical: 1000,
};

const formatSize = (sizeKb: number): string => {
  if (sizeKb >= 1024) {
    return `${(sizeKb / 1024).toFixed(2)} MB`;
  }
  return `${sizeKb.toFixed(1)} KB`;
};

const estimateBundleSizeKb = (bundle: InvoiceBundle): number => {
  const invoices = bundle.invoices ?? [];
  // Base overhead for bundle metadata plus a per-invoice payload estimate.
  const baseOverheadKb = 2;
  const perInvoiceKb = 1.5;
  let payloadKb = 0;

  for (const invoice of invoices) {
    const amount = typeof invoice.amount === 'number' ? invoice.amount : 0;
    // Larger amounts imply more line items / metadata.
    payloadKb += perInvoiceKb + Math.min(amount / 10000, 5);
  }

  return Number((baseOverheadKb + payloadKb).toFixed(2));
};

const getSeverity = (
  sizeKb: number,
  thresholds: BundleSizeThresholds,
): BundleSizeMetrics['severity'] => {
  if (sizeKb >= thresholds.critical) {
    return 'critical';
  }
  if (sizeKb >= thresholds.warning) {
    return 'warning';
  }
  return 'ok';
};

const buildOptimizationHints = (
  sizeKb: number,
  invoiceCount: number,
  severity: BundleSizeMetrics['severity'],
  thresholds: BundleSizeThresholds,
): string[] => {
  const hints: string[] = [];

  if (severity === 'critical') {
    hints.push(
      `Bundle exceeds the critical threshold of ${formatSize(thresholds.critical)}. Consider splitting it into smaller bundles.`,
    );
  } else if (severity === 'warning') {
    hints.push(
      `Bundle exceeds the warning threshold of ${formatSize(thresholds.warning)}. Review for unnecessary invoices.`,
    );
  }

  if (invoiceCount > 50) {
    hints.push(
      `Bundle contains ${invoiceCount} invoices. Consider archiving settled invoices to reduce size.`,
    );
  }

  if (sizeKb > 0 && invoiceCount > 0 && sizeKb / invoiceCount > 5) {
    hints.push(
      'Average size per invoice is high. Check for oversized attachments or verbose metadata.',
    );
  }

  if (hints.length === 0) {
    hints.push('Bundle size is within recommended limits.');
  }

  return hints;
};

interface BundleAnalytics {
  bundleId: string;
  name: string;
  invoiceCount: number;
  totalAmount: number;
  paidAmount: number;
  completionRate: number;
  statusBreakdown: Record<string, number>;
}

const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
};

const formatPercent = (value: number): string => {
  return `${(value * 100).toFixed(1)}%`;
};

const computeAnalytics = (bundle: InvoiceBundle): BundleAnalytics => {
  const invoices = bundle.invoices ?? [];
  const invoiceCount = invoices.length;

  let totalAmount = 0;
  let paidAmount = 0;
  const statusBreakdown: Record<string, number> = {};

  for (const invoice of invoices) {
    const amount = typeof invoice.amount === 'number' ? invoice.amount : 0;
    totalAmount += amount;

    const status = invoice.status ?? 'unknown';
    statusBreakdown[status] = (statusBreakdown[status] ?? 0) + 1;

    if (status === 'paid') {
      paidAmount += amount;
    }
  }

  const completionRate = totalAmount > 0 ? paidAmount / totalAmount : 0;

  return {
    bundleId: bundle.id,
    name: bundle.name ?? `Bundle ${bundle.id}`,
    invoiceCount,
    totalAmount,
    paidAmount,
    completionRate,
    statusBreakdown,
  };
};

const BundleAnalyticsPanel: React.FC<BundleAnalyticsPanelProps> = ({
  bundles,
  className,
  sizeThresholds = DEFAULT_SIZE_THRESHOLDS,
}) => {
  const analytics = useMemo<BundleAnalytics[]>(() => {
    if (!Array.isArray(bundles)) {
      return [];
    }
    return bundles.map(computeAnalytics);
  }, [bundles]);

  const sizeMetrics = useMemo<BundleSizeMetrics[]>(() => {
    if (!Array.isArray(bundles)) {
      return [];
    }

    const rawSizes = bundles.map((bundle) => ({
      bundle,
      sizeKb: estimateBundleSizeKb(bundle),
    }));
    const totalSizeKb = rawSizes.reduce((sum, item) => sum + item.sizeKb, 0);

    return rawSizes.map(({ bundle, sizeKb }) => {
      const invoiceCount = bundle.invoices?.length ?? 0;
      const severity = getSeverity(sizeKb, sizeThresholds);
      return {
        bundleId: bundle.id,
        name: bundle.name ?? `Bundle ${bundle.id}`,
        sizeKb,
        invoiceCount,
        averageSizeKb: invoiceCount > 0 ? sizeKb / invoiceCount : 0,
        shareOfTotal: totalSizeKb > 0 ? sizeKb / totalSizeKb : 0,
        severity,
        hints: buildOptimizationHints(sizeKb, invoiceCount, severity, sizeThresholds),
      };
    });
  }, [bundles, sizeThresholds]);

  const totalSizeKb = useMemo(
    () => sizeMetrics.reduce((sum, item) => sum + item.sizeKb, 0),
    [sizeMetrics],
  );

  const largestBundle = useMemo(() => {
    if (sizeMetrics.length === 0) {
      return null;
    }
    return sizeMetrics.reduce((largest, item) =>
      item.sizeKb > largest.sizeKb ? item : largest,
    );
  }, [sizeMetrics]);

  const flaggedCount = useMemo(
    () => sizeMetrics.filter((item) => item.severity !== 'ok').length,
    [sizeMetrics],
  );

  const totals = useMemo(() => {
    return analytics.reduce(
      (acc, item) => {
        acc.invoiceCount += item.invoiceCount;
        acc.totalAmount += item.totalAmount;
        acc.paidAmount += item.paidAmount;
        return acc;
      },
      { invoiceCount: 0, totalAmount: 0, paidAmount: 0 },
    );
  }, [analytics]);

  const overallCompletionRate =
    totals.totalAmount > 0 ? totals.paidAmount / totals.totalAmount : 0;

  if (analytics.length === 0) {
    return (
      <div className={className} data-testid="bundle-analytics-panel">
        <p className="bundle-analytics-empty">No bundle analytics available.</p>
      </div>
    );
  }

  return (
    <div className={className} data-testid="bundle-analytics-panel">
      <header className="bundle-analytics-header">
        <h2>Bundle Analytics</h2>
        <div className="bundle-analytics-summary" data-testid="bundle-analytics-summary">
          <span>
            Bundles: <strong>{analytics.length}</strong>
          </span>
          <span>
            Invoices: <strong>{totals.invoiceCount}</strong>
          </span>
          <span>
            Total: <strong>{formatCurrency(totals.totalAmount)}</strong>
          </span>
          <span>
            Paid: <strong>{formatCurrency(totals.paidAmount)}</strong>
          </span>
          <span>
            Completion: <strong>{formatPercent(overallCompletionRate)}</strong>
          </span>
        </div>
      </header>

      <section className="bundle-size-section" data-testid="bundle-size-section">
        <h3>Bundle Size Analysis</h3>
        <div className="bundle-size-summary" data-testid="bundle-size-summary">
          <span>
            Total Size: <strong data-testid="bundle-size-total">{formatSize(totalSizeKb)}</strong>
          </span>
          <span>
            Largest Bundle:{' '}
            <strong data-testid="bundle-size-largest">
              {largestBundle ? `${largestBundle.name} (${formatSize(largestBundle.sizeKb)})` : 'N/A'}
            </strong>
          </span>
          <span>
            Flagged: <strong data-testid="bundle-size-flagged">{flaggedCount}</strong>
          </span>
          <span>
            Thresholds: <strong data-testid="bundle-size-thresholds">
              warning {formatSize(sizeThresholds.warning)} / critical {formatSize(sizeThresholds.critical)}
            </strong>
          </span>
        </div>

        <table className="bundle-size-table" data-testid="bundle-size-table">
          <thead>
            <tr>
              <th scope="col">Bundle</th>
              <th scope="col">Size</th>
              <th scope="col">Invoices</th>
              <th scope="col">Avg / Invoice</th>
              <th scope="col">Share of Total</th>
              <th scope="col">Status</th>
              <th scope="col">Optimization Hints</th>
            </tr>
          </thead>
          <tbody>
            {sizeMetrics.map((item) => (
              <tr
                key={item.bundleId}
                data-testid={`bundle-size-row-${item.bundleId}`}
                data-severity={item.severity}
              >
                <td>{item.name}</td>
                <td data-testid={`bundle-size-value-${item.bundleId}`}>
                  {formatSize(item.sizeKb)}
                </td>
                <td>{item.invoiceCount}</td>
                <td>{formatSize(item.averageSizeKb)}</td>
                <td>{formatPercent(item.shareOfTotal)}</td>
                <td>
                  <span
                    className={`bundle-size-severity bundle-size-severity-${item.severity}`}
                    data-testid={`bundle-size-severity-${item.bundleId}`}
                  >
                    {item.severity}
                  </span>
                </td>
                <td>
                  <ul
                    className="bundle-size-hints"
                    data-testid={`bundle-size-hints-${item.bundleId}`}
                  >
                    {item.hints.map((hint, index) => (
                      <li key={index}>{hint}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <table className="bundle-analytics-table">
        <thead>
          <tr>
            <th scope="col">Bundle</th>
            <th scope="col">Invoices</th>
            <th scope="col">Total Amount</th>
            <th scope="col">Paid Amount</th>
            <th scope="col">Completion Rate</th>
            <th scope="col">Status Breakdown</th>
          </tr>
        </thead>
        <tbody>
          {analytics.map((item) => (
            <tr key={item.bundleId} data-testid={`bundle-analytics-row-${item.bundleId}`}>
              <td>{item.name}</td>
              <td>{item.invoiceCount}</td>
              <td>{formatCurrency(item.totalAmount)}</td>
              <td>{formatCurrency(item.paidAmount)}</td>
              <td>{formatPercent(item.completionRate)}</td>
              <td>
                <ul className="bundle-analytics-status-list">
                  {Object.entries(item.statusBreakdown).map(([status, count]) => (
                    <li key={status}>
                      <span className={`bundle-analytics-status bundle-analytics-status-${status}`}>
                        {status}
                      </span>
                      : {count}
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default BundleAnalyticsPanel;