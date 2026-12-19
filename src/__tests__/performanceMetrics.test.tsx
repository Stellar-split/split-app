import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

interface Metric {
  id: string;
  label: string;
  value: number;
  unit: string;
  threshold: number;
  higherIsBetter?: boolean;
}

const DEFAULT_METRICS: Metric[] = [
  { id: 'cpu', label: 'CPU Usage', value: 42, unit: '%', threshold: 80 },
  { id: 'memory', label: 'Memory Usage', value: 65, unit: '%', threshold: 90 },
  { id: 'latency', label: 'Latency', value: 120, unit: 'ms', threshold: 200 },
  { id: 'throughput', label: 'Throughput', value: 1500, unit: 'req/s', threshold: 1000, higherIsBetter: true },
];

function isAlertTriggered(metric: Metric): boolean {
  if (metric.higherIsBetter) {
    return metric.value < metric.threshold;
  }
  return metric.value > metric.threshold;
}

function computeKpiScore(metrics: Metric[]): number {
  if (metrics.length === 0) return 0;
  const healthy = metrics.filter((m) => !isAlertTriggered(m)).length;
  return Math.round((healthy / metrics.length) * 100);
}

function GaugeWidget({ metric }: { metric: Metric }) {
  const alert = isAlertTriggered(metric);
  const max = metric.higherIsBetter
    ? Math.max(metric.threshold * 2, metric.value)
    : Math.max(metric.threshold * 1.5, metric.value);
  const pct = Math.min(100, Math.round((metric.value / max) * 100));

  return (
    <div
      data-testid={`gauge-${metric.id}`}
      role="meter"
      aria-label={metric.label}
      aria-valuenow={metric.value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={alert ? 'gauge gauge--alert' : 'gauge'}
    >
      <span className="gauge__label">{metric.label}</span>
      <span className="gauge__value">
        {metric.value}
        {metric.unit}
      </span>
      <div className="gauge__bar" style={{ width: `${pct}%` }} />
      {alert && (
        <span data-testid={`alert-${metric.id}`} role="alert">
          Threshold breached
        </span>
      )}
    </div>
  );
}

function PerformanceMetricsDashboard({ metrics = DEFAULT_METRICS }: { metrics?: Metric[] }) {
  const [current, setCurrent] = React.useState<Metric[]>(metrics);
  const kpiScore = computeKpiScore(current);
  const alerts = current.filter(isAlertTriggered);

  const handleRefresh = () => {
    setCurrent((prev) => prev.map((m) => ({ ...m })));
  };

  return (
    <section data-testid="performance-metrics-dashboard">
      <header>
        <h1>Performance Metrics</h1>
        <div data-testid="kpi-score">KPI Score: {kpiScore}%</div>
        <button type="button" onClick={handleRefresh}>
          Refresh
        </button>
      </header>

      <div data-testid="metrics-display">
        {current.map((metric) => (
          <GaugeWidget key={metric.id} metric={metric} />
        ))}
      </div>

      <div data-testid="alerts-panel">
        {alerts.length > 0 ? (
          <ul>
            {alerts.map((a) => (
              <li key={a.id} data-testid={`alert-item-${a.id}`}>
                {a.label} alert: {a.value}
                {a.unit} (threshold {a.threshold}
                {a.unit})
              </li>
            ))}
          </ul>
        ) : (
          <p data-testid="no-alerts">All metrics within thresholds</p>
        )}
      </div>
    </section>
  );
}

describe('PerformanceMetricsDashboard', () => {
  it('renders the metrics display surface', () => {
    render(<PerformanceMetricsDashboard />);
    expect(screen.getByTestId('performance-metrics-dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('metrics-display')).toBeInTheDocument();
  });

  it('displays all provided metrics', () => {
    render(<PerformanceMetricsDashboard />);
    DEFAULT_METRICS.forEach((m) => {
      expect(screen.getByTestId(`gauge-${m.id}`)).toBeInTheDocument();
    });
  });

  it('tracks KPI score accurately for healthy metrics', () => {
    render(<PerformanceMetricsDashboard />);
    expect(screen.getByTestId('kpi-score')).toHaveTextContent('KPI Score: 100%');
  });

  it('computes KPI score when some metrics breach thresholds', () => {
    const metrics: Metric[] = [
      { id: 'cpu', label: 'CPU Usage', value: 95, unit: '%', threshold: 80 },
      { id: 'memory', label: 'Memory Usage', value: 50, unit: '%', threshold: 90 },
    ];
    render(<PerformanceMetricsDashboard metrics={metrics} />);
    expect(screen.getByTestId('kpi-score')).toHaveTextContent('KPI Score: 50%');
  });

  it('renders gauge widgets with accessible meter roles', () => {
    render(<PerformanceMetricsDashboard />);
    const gauge = screen.getByTestId('gauge-cpu');
    expect(gauge).toHaveAttribute('role', 'meter');
    expect(gauge).toHaveAttribute('aria-valuenow', '42');
  });

  it('triggers alerts when thresholds are breached', () => {
    const metrics: Metric[] = [
      { id: 'cpu', label: 'CPU Usage', value: 95, unit: '%', threshold: 80 },
    ];
    render(<PerformanceMetricsDashboard metrics={metrics} />);
    expect(screen.getByTestId('alert-cpu')).toBeInTheDocument();
    expect(screen.getByTestId('alert-item-cpu')).toBeInTheDocument();
  });

  it('shows no alerts when all metrics are healthy', () => {
    render(<PerformanceMetricsDashboard />);
    expect(screen.getByTestId('no-alerts')).toBeInTheDocument();
  });

  it('refreshes metrics when refresh button is clicked', () => {
    render(<PerformanceMetricsDashboard />);
    fireEvent.click(screen.getByRole('button', { name: /refresh/i }));
    expect(screen.getByTestId('metrics-display')).toBeInTheDocument();
    expect(screen.getByTestId('kpi-score')).toHaveTextContent('KPI Score: 100%');
  });
});
