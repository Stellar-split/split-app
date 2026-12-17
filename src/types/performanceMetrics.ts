export type MetricUnit = 'ms' | 's' | 'percent' | 'count' | 'bytes' | 'ops/s';

export type MetricStatus = 'ok' | 'warning' | 'critical';

export type AlertSeverity = 'info' | 'warning' | 'critical';

export interface PerformanceMetric {
  id: string;
  name: string;
  description?: string;
  value: number;
  unit: MetricUnit;
  /** Optional target/goal value used for KPI tracking. */
  target?: number;
  /** Optional previous value used to compute trend/delta. */
  previousValue?: number;
  /** Timestamp (ms since epoch) when the metric was recorded. */
  timestamp: number;
  /** Optional min/max bounds for gauge rendering. */
  min?: number;
  max?: number;
}

export interface MetricThreshold {
  /** Value at or above which the metric is considered a warning. */
  warning?: number;
  /** Value at or above which the metric is considered critical. */
  critical?: number;
  /** When true, lower values are worse (e.g. throughput). */
  lowerIsBetter?: boolean;
}

export interface MetricAlert {
  id: string;
  metricId: string;
  metricName: string;
  severity: AlertSeverity;
  message: string;
  value: number;
  threshold: number;
  unit: MetricUnit;
  timestamp: number;
  acknowledged?: boolean;
}

export interface KpiSummary {
  metricId: string;
  name: string;
  current: number;
  target?: number;
  /** Percentage of target achieved (0-100+), when a target is defined. */
  achievement?: number;
  /** Absolute change from previous value. */
  delta?: number;
  /** Percentage change from previous value. */
  deltaPercent?: number;
  status: MetricStatus;
  unit: MetricUnit;
}

export interface GaugeWidgetConfig {
  metricId: string;
  label: string;
  min: number;
  max: number;
  unit: MetricUnit;
  thresholds?: MetricThreshold;
}

export interface PerformanceMetricsState {
  metrics: PerformanceMetric[];
  thresholds: Record<string, MetricThreshold>;
  alerts: MetricAlert[];
  kpis: KpiSummary[];
  gauges: GaugeWidgetConfig[];
  lastUpdated: number;
}

export interface PerformanceMetricsDashboardProps {
  metrics: PerformanceMetric[];
  thresholds?: Record<string, MetricThreshold>;
  gauges?: GaugeWidgetConfig[];
  title?: string;
  onAlert?: (alert: MetricAlert) => void;
  onAcknowledgeAlert?: (alertId: string) => void;
}
