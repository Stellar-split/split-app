export type MetricStatus = 'ok' | 'warning' | 'critical';

export interface MetricThresholds {
  warning: number;
  critical: number;
}

export interface MetricDefinition {
  id: string;
  label: string;
  unit: string;
  /** Higher values are worse when true (e.g. latency), better when false (e.g. throughput). */
  higherIsWorse: boolean;
  thresholds: MetricThresholds;
  min?: number;
  max?: number;
}

export interface MetricSample {
  metricId: string;
  value: number;
  timestamp: number;
}

export interface MetricSnapshot {
  metricId: string;
  label: string;
  unit: string;
  value: number;
  previousValue: number | null;
  delta: number | null;
  status: MetricStatus;
  min: number;
  max: number;
  /** Normalized 0-100 position for gauge rendering. */
  gaugePercent: number;
  sampleCount: number;
}

export interface MetricAlert {
  metricId: string;
  label: string;
  status: Exclude<MetricStatus, 'ok'>;
  value: number;
  threshold: number;
  unit: string;
  message: string;
  timestamp: number;
}

export interface PerformanceMetricsReport {
  snapshots: MetricSnapshot[];
  alerts: MetricAlert[];
  generatedAt: number;
}

export const DEFAULT_METRICS: MetricDefinition[] = [
  {
    id: 'latency',
    label: 'Response Latency',
    unit: 'ms',
    higherIsWorse: true,
    thresholds: { warning: 200, critical: 500 },
    min: 0,
    max: 1000,
  },
  {
    id: 'throughput',
    label: 'Throughput',
    unit: 'req/s',
    higherIsWorse: false,
    thresholds: { warning: 100, critical: 50 },
    min: 0,
    max: 500,
  },
  {
    id: 'errorRate',
    label: 'Error Rate',
    unit: '%',
    higherIsWorse: true,
    thresholds: { warning: 1, critical: 5 },
    min: 0,
    max: 10,
  },
  {
    id: 'cpuUsage',
    label: 'CPU Usage',
    unit: '%',
    higherIsWorse: true,
    thresholds: { warning: 70, critical: 90 },
    min: 0,
    max: 100,
  },
];

export function evaluateMetricStatus(
  value: number,
  definition: MetricDefinition,
): MetricStatus {
  const { warning, critical } = definition.thresholds;
  if (definition.higherIsWorse) {
    if (value >= critical) return 'critical';
    if (value >= warning) return 'warning';
    return 'ok';
  }
  if (value <= critical) return 'critical';
  if (value <= warning) return 'warning';
  return 'ok';
}

export function computeGaugePercent(
  value: number,
  definition: MetricDefinition,
): number {
  const min = definition.min ?? 0;
  const max = definition.max ?? Math.max(value, definition.thresholds.critical * 2, 1);
  if (max <= min) return 0;
  const clamped = Math.min(Math.max(value, min), max);
  return Math.round(((clamped - min) / (max - min)) * 100);
}

export function recordMetricSample(
  samples: MetricSample[],
  sample: MetricSample,
): MetricSample[] {
  return [...samples, sample];
}

export function getLatestSamples(
  samples: MetricSample[],
): Map<string, MetricSample[]> {
  const grouped = new Map<string, MetricSample[]>();
  for (const sample of samples) {
    const list = grouped.get(sample.metricId) ?? [];
    list.push(sample);
    grouped.set(sample.metricId, list);
  }
  for (const list of grouped.values()) {
    list.sort((a, b) => a.timestamp - b.timestamp);
  }
  return grouped;
}

export function buildMetricSnapshot(
  definition: MetricDefinition,
  samples: MetricSample[],
): MetricSnapshot | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a.timestamp - b.timestamp);
  const latest = sorted[sorted.length - 1];
  const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null;
  const value = latest.value;
  return {
    metricId: definition.id,
    label: definition.label,
    unit: definition.unit,
    value,
    previousValue: previous ? previous.value : null,
    delta: previous ? value - previous.value : null,
    status: evaluateMetricStatus(value, definition),
    min: definition.min ?? 0,
    max: definition.max ?? Math.max(value, definition.thresholds.critical * 2, 1),
    gaugePercent: computeGaugePercent(value, definition),
    sampleCount: sorted.length,
  };
}

export function buildMetricAlerts(
  snapshots: MetricSnapshot[],
  definitions: MetricDefinition[],
  timestamp: number,
): MetricAlert[] {
  const byId = new Map(definitions.map((d) => [d.id, d]));
  const alerts: MetricAlert[] = [];
  for (const snapshot of snapshots) {
    if (snapshot.status === 'ok') continue;
    const definition = byId.get(snapshot.metricId);
    if (!definition) continue;
    const threshold =
      snapshot.status === 'critical'
        ? definition.thresholds.critical
        : definition.thresholds.warning;
    const direction = definition.higherIsWorse ? 'above' : 'below';
    alerts.push({
      metricId: snapshot.metricId,
      label: snapshot.label,
      status: snapshot.status,
      value: snapshot.value,
      threshold,
      unit: snapshot.unit,
      message: `${snapshot.label} is ${snapshot.value}${snapshot.unit}, ${direction} ${snapshot.status} threshold of ${threshold}${snapshot.unit}`,
      timestamp,
    });
  }
  return alerts;
}

export function buildPerformanceMetricsReport(
  samples: MetricSample[],
  definitions: MetricDefinition[] = DEFAULT_METRICS,
  generatedAt: number = Date.now(),
): PerformanceMetricsReport {
  const grouped = getLatestSamples(samples);
  const snapshots: MetricSnapshot[] = [];
  for (const definition of definitions) {
    const metricSamples = grouped.get(definition.id) ?? [];
    const snapshot = buildMetricSnapshot(definition, metricSamples);
    if (snapshot) snapshots.push(snapshot);
  }
  const alerts = buildMetricAlerts(snapshots, definitions, generatedAt);
  return { snapshots, alerts, generatedAt };
}
