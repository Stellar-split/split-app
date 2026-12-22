import React, { useMemo, useState } from 'react';

export interface PerformanceMetric {
  id: string;
  label: string;
  value: number;
  unit?: string;
  min?: number;
  max?: number;
  warningThreshold?: number;
  criticalThreshold?: number;
  higherIsBetter?: boolean;
}

export interface BundleAsset {
  name: string;
  size: number;
  gzipSize?: number;
  type?: 'js' | 'css' | 'image' | 'font' | 'other';
}

export interface BundleAnalysis {
  assets: BundleAsset[];
  totalSize?: number;
  totalGzipSize?: number;
  budget?: number;
  warningThreshold?: number;
  criticalThreshold?: number;
}

export interface OptimizationHint {
  id: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'critical';
  assetName?: string;
  potentialSavings?: number;
}

export interface PerformanceMetricsDashboardProps {
  metrics: PerformanceMetric[];
  title?: string;
  onAlert?: (metric: PerformanceMetric, level: 'warning' | 'critical') => void;
  bundleAnalysis?: BundleAnalysis;
}

export type AlertLevel = 'ok' | 'warning' | 'critical';

export interface MetricAlert {
  metricId: string;
  label: string;
  level: AlertLevel;
  message: string;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const getAlertLevel = (metric: PerformanceMetric): AlertLevel => {
  const { value, warningThreshold, criticalThreshold, higherIsBetter = true } = metric;
  if (criticalThreshold !== undefined) {
    const breached = higherIsBetter ? value <= criticalThreshold : value >= criticalThreshold;
    if (breached) return 'critical';
  }
  if (warningThreshold !== undefined) {
    const breached = higherIsBetter ? value <= warningThreshold : value >= warningThreshold;
    if (breached) return 'warning';
  }
  return 'ok';
};

export const evaluateAlerts = (metrics: PerformanceMetric[]): MetricAlert[] => {
  const alerts: MetricAlert[] = [];
  for (const metric of metrics) {
    const level = getAlertLevel(metric);
    if (level === 'ok') continue;
    const direction = metric.higherIsBetter === false ? 'above' : 'below';
    const threshold =
      level === 'critical' ? metric.criticalThreshold : metric.warningThreshold;
    alerts.push({
      metricId: metric.id,
      label: metric.label,
      level,
      message: `${metric.label} is ${direction} ${level} threshold (${threshold}${metric.unit ?? ''})`,
    });
  }
  return alerts;
};

const formatValue = (metric: PerformanceMetric): string => {
  const rounded = Number.isInteger(metric.value)
    ? metric.value.toString()
    : metric.value.toFixed(2);
  return metric.unit ? `${rounded}${metric.unit}` : rounded;
};

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  const rounded = exponent === 0 ? Math.round(value) : Number(value.toFixed(2));
  return `${rounded} ${units[exponent]}`;
};

export const getBundleTotalSize = (analysis: BundleAnalysis): number => {
  if (analysis.totalSize !== undefined) return analysis.totalSize;
  return analysis.assets.reduce((sum, asset) => sum + asset.size, 0);
};

export const getBundleTotalGzipSize = (analysis: BundleAnalysis): number | undefined => {
  if (analysis.totalGzipSize !== undefined) return analysis.totalGzipSize;
  const gzipped = analysis.assets.filter((asset) => asset.gzipSize !== undefined);
  if (gzipped.length === 0) return undefined;
  return gzipped.reduce((sum, asset) => sum + (asset.gzipSize ?? 0), 0);
};

export const getBundleAlertLevel = (analysis: BundleAnalysis): AlertLevel => {
  const total = getBundleTotalSize(analysis);
  if (analysis.criticalThreshold !== undefined && total >= analysis.criticalThreshold) {
    return 'critical';
  }
  if (analysis.warningThreshold !== undefined && total >= analysis.warningThreshold) {
    return 'warning';
  }
  return 'ok';
};

export const generateOptimizationHints = (analysis: BundleAnalysis): OptimizationHint[] => {
  const hints: OptimizationHint[] = [];
  const total = getBundleTotalSize(analysis);

  if (analysis.budget !== undefined && total > analysis.budget) {
    hints.push({
      id: 'bundle-budget-exceeded',
      title: 'Bundle budget exceeded',
      description: `Total bundle size (${formatBytes(total)}) exceeds the budget of ${formatBytes(analysis.budget)}.`,
      severity: 'critical',
      potentialSavings: total - analysis.budget,
    });
  }

  const largeAssets = analysis.assets.filter((asset) => asset.size > 250 * 1024);
  for (const asset of largeAssets) {
    hints.push({
      id: `large-asset-${asset.name}`,
      title: `Large asset: ${asset.name}`,
      description: `${asset.name} is ${formatBytes(asset.size)}. Consider code splitting or lazy loading.`,
      severity: asset.size > 500 * 1024 ? 'critical' : 'warning',
      assetName: asset.name,
    });
  }

  const unminifiedJs = analysis.assets.filter(
    (asset) => (asset.type === 'js' || asset.name.endsWith('.js')) && asset.gzipSize === undefined,
  );
  if (unminifiedJs.length > 0) {
    hints.push({
      id: 'missing-gzip-js',
      title: 'Enable compression for JavaScript assets',
      description: `${unminifiedJs.length} JavaScript asset(s) have no gzip size reported. Enable gzip/brotli compression.`,
      severity: 'info',
    });
  }

  const cssAssets = analysis.assets.filter(
    (asset) => asset.type === 'css' || asset.name.endsWith('.css'),
  );
  const cssTotal = cssAssets.reduce((sum, asset) => sum + asset.size, 0);
  if (cssTotal > 100 * 1024) {
    hints.push({
      id: 'large-css',
      title: 'Large CSS bundle',
      description: `CSS assets total ${formatBytes(cssTotal)}. Consider purging unused styles.`,
      severity: 'warning',
    });
  }

  return hints;
};

const GaugeWidget: React.FC<{ metric: PerformanceMetric }> = ({ metric }) => {
  const min = metric.min ?? 0;
  const max = metric.max ?? 100;
  const level = getAlertLevel(metric);
  const ratio = max === min ? 0 : clamp((metric.value - min) / (max - min), 0, 1);
  const percentage = Math.round(ratio * 100);

  return (
    <div
      className={`performance-gauge performance-gauge--${level}`}
      data-testid={`gauge-${metric.id}`}
      role="meter"
      aria-label={metric.label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={metric.value}
    >
      <div className="performance-gauge__label">{metric.label}</div>
      <div className="performance-gauge__track">
        <div
          className="performance-gauge__fill"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <div className="performance-gauge__value">{formatValue(metric)}</div>
    </div>
  );
};

const BundleAnalysisSection: React.FC<{ analysis: BundleAnalysis }> = ({ analysis }) => {
  const total = getBundleTotalSize(analysis);
  const totalGzip = getBundleTotalGzipSize(analysis);
  const level = getBundleAlertLevel(analysis);
  const hints = useMemo(() => generateOptimizationHints(analysis), [analysis]);
  const sortedAssets = useMemo(
    () => [...analysis.assets].sort((a, b) => b.size - a.size),
    [analysis.assets],
  );

  return (
    <section
      className={`bundle-analysis bundle-analysis--${level}`}
      data-testid="bundle-analysis"
    >
      <header className="bundle-analysis__header">
        <h3>Bundle Analysis</h3>
      </header>

      <div className="bundle-analysis__summary" data-testid="bundle-summary">
        <div className="bundle-summary__item" data-testid="bundle-total-size">
          <span className="bundle-summary__label">Total Size</span>
          <span className="bundle-summary__value">{formatBytes(total)}</span>
        </div>
        {totalGzip !== undefined && (
          <div className="bundle-summary__item" data-testid="bundle-total-gzip">
            <span className="bundle-summary__label">Gzip Size</span>
            <span className="bundle-summary__value">{formatBytes(totalGzip)}</span>
          </div>
        )}
        {analysis.budget !== undefined && (
          <div className="bundle-summary__item" data-testid="bundle-budget">
            <span className="bundle-summary__label">Budget</span>
            <span className="bundle-summary__value">{formatBytes(analysis.budget)}</span>
          </div>
        )}
        <div
          className={`bundle-summary__status bundle-summary__status--${level}`}
          data-testid="bundle-status"
        >
          {level === 'ok' ? 'Within budget' : level === 'warning' ? 'Warning' : 'Critical'}
        </div>
      </div>

      <ul className="bundle-analysis__assets" data-testid="bundle-assets">
        {sortedAssets.map((asset) => (
          <li
            key={asset.name}
            className="bundle-asset"
            data-testid={`bundle-asset-${asset.name}`}
          >
            <span className="bundle-asset__name">{asset.name}</span>
            <span className="bundle-asset__size">{formatBytes(asset.size)}</span>
            {asset.gzipSize !== undefined && (
              <span className="bundle-asset__gzip">{formatBytes(asset.gzipSize)}</span>
            )}
          </li>
        ))}
      </ul>

      {hints.length > 0 && (
        <div className="bundle-analysis__hints" data-testid="bundle-hints">
          <h4>Optimization Hints</h4>
          <ul>
            {hints.map((hint) => (
              <li
                key={hint.id}
                className={`bundle-hint bundle-hint--${hint.severity}`}
                data-testid={`bundle-hint-${hint.id}`}
              >
                <strong>{hint.title}</strong>
                <span>{hint.description}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
};

const PerformanceMetricsDashboard: React.FC<PerformanceMetricsDashboardProps> = ({
  metrics,
  title = 'Performance Metrics',
  onAlert,
  bundleAnalysis,
}) => {
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});

  const alerts = useMemo(() => evaluateAlerts(metrics), [metrics]);

  const visibleAlerts = alerts.filter((alert) => !dismissed[alert.metricId]);

  React.useEffect(() => {
    if (!onAlert) return;
    for (const alert of alerts) {
      if (alert.level === 'warning' || alert.level === 'critical') {
        const metric = metrics.find((m) => m.id === alert.metricId);
        if (metric) onAlert(metric, alert.level);
      }
    }
  }, [alerts, metrics, onAlert]);

  const dismissAlert = (metricId: string) => {
    setDismissed((prev) => ({ ...prev, [metricId]: true }));
  };

  return (
    <section className="performance-metrics-dashboard" data-testid="performance-metrics-dashboard">
      <header className="performance-metrics-dashboard__header">
        <h2>{title}</h2>
      </header>

      {visibleAlerts.length > 0 && (
        <div className="performance-metrics-dashboard__alerts" role="alert">
          {visibleAlerts.map((alert) => (
            <div
              key={alert.metricId}
              className={`performance-alert performance-alert--${alert.level}`}
              data-testid={`alert-${alert.metricId}`}
            >
              <span>{alert.message}</span>
              <button
                type="button"
                aria-label={`Dismiss ${alert.label} alert`}
                onClick={() => dismissAlert(alert.metricId)}
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="performance-metrics-dashboard__kpis">
        {metrics.map((metric) => (
          <div
            key={metric.id}
            className="performance-kpi"
            data-testid={`kpi-${metric.id}`}
          >
            <span className="performance-kpi__label">{metric.label}</span>
            <span className="performance-kpi__value">{formatValue(metric)}</span>
          </div>
        ))}
      </div>

      <div className="performance-metrics-dashboard__gauges">
        {metrics.map((metric) => (
          <GaugeWidget key={metric.id} metric={metric} />
        ))}
      </div>

      {bundleAnalysis && <BundleAnalysisSection analysis={bundleAnalysis} />}
    </section>
  );
};

export default PerformanceMetricsDashboard;
