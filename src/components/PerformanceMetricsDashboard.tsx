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

export interface PerformanceMetricsDashboardProps {
  metrics: PerformanceMetric[];
  title?: string;
  onAlert?: (metric: PerformanceMetric, level: 'warning' | 'critical') => void;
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

const PerformanceMetricsDashboard: React.FC<PerformanceMetricsDashboardProps> = ({
  metrics,
  title = 'Performance Metrics',
  onAlert,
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
    </section>
  );
};

export default PerformanceMetricsDashboard;
