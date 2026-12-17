import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';

interface ReportConfig {
  name: string;
  metrics: string[];
  dateRange: '7d' | '30d' | '90d';
  groupBy: 'day' | 'week' | 'month';
}

interface ReportResult {
  config: ReportConfig;
  rows: Array<{ label: string; value: number }>;
  generatedAt: string;
}

const DEFAULT_CONFIG: ReportConfig = {
  name: 'Untitled Report',
  metrics: ['users'],
  dateRange: '30d',
  groupBy: 'day',
};

const AVAILABLE_METRICS = ['users', 'sessions', 'revenue', 'conversion'];

function generateReport(config: ReportConfig): ReportResult {
  const points = config.groupBy === 'day' ? 7 : config.groupBy === 'week' ? 4 : 3;
  const rows = Array.from({ length: points }, (_, i) => ({
    label: `${config.groupBy} ${i + 1}`,
    value: (i + 1) * config.metrics.length * 10,
  }));
  return { config, rows, generatedAt: new Date().toISOString() };
}

function exportReport(report: ReportResult, format: 'csv' | 'json'): string {
  if (format === 'json') {
    return JSON.stringify(report, null, 2);
  }
  const header = 'label,value';
  const body = report.rows.map((r) => `${r.label},${r.value}`).join('\n');
  return `${header}\n${body}`;
}

function ReportBuilder({
  config,
  onChange,
  onGenerate,
}: {
  config: ReportConfig;
  onChange: (config: ReportConfig) => void;
  onGenerate: () => void;
}) {
  const toggleMetric = (metric: string) => {
    const metrics = config.metrics.includes(metric)
      ? config.metrics.filter((m) => m !== metric)
      : [...config.metrics, metric];
    onChange({ ...config, metrics });
  };

  return (
    <div data-testid="report-builder">
      <label>
        Report name
        <input
          aria-label="Report name"
          value={config.name}
          onChange={(e) => onChange({ ...config, name: e.target.value })}
        />
      </label>
      <fieldset>
        <legend>Metrics</legend>
        {AVAILABLE_METRICS.map((metric) => (
          <label key={metric}>
            <input
              type="checkbox"
              aria-label={metric}
              checked={config.metrics.includes(metric)}
              onChange={() => toggleMetric(metric)}
            />
            {metric}
          </label>
        ))}
      </fieldset>
      <label>
        Date range
        <select
          aria-label="Date range"
          value={config.dateRange}
          onChange={(e) =>
            onChange({ ...config, dateRange: e.target.value as ReportConfig['dateRange'] })
          }
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="90d">Last 90 days</option>
        </select>
      </label>
      <label>
        Group by
        <select
          aria-label="Group by"
          value={config.groupBy}
          onChange={(e) =>
            onChange({ ...config, groupBy: e.target.value as ReportConfig['groupBy'] })
          }
        >
          <option value="day">Day</option>
          <option value="week">Week</option>
          <option value="month">Month</option>
        </select>
      </label>
      <button type="button" onClick={onGenerate}>
        Generate report
      </button>
    </div>
  );
}

function DashboardWidget({ report }: { report: ReportResult }) {
  const total = report.rows.reduce((sum, r) => sum + r.value, 0);
  return (
    <div data-testid="dashboard-widget">
      <h3>{report.config.name}</h3>
      <p data-testid="widget-total">{total}</p>
      <ul>
        {report.rows.map((row) => (
          <li key={row.label}>
            {row.label}: {row.value}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ReportingDashboard() {
  const [config, setConfig] = React.useState<ReportConfig>(DEFAULT_CONFIG);
  const [report, setReport] = React.useState<ReportResult | null>(null);
  const [widgets, setWidgets] = React.useState<ReportResult[]>([]);
  const [exportFormat, setExportFormat] = React.useState<'csv' | 'json'>('csv');
  const [exported, setExported] = React.useState<string>('');

  const handleGenerate = () => {
    const result = generateReport(config);
    setReport(result);
  };

  const handleAddWidget = () => {
    if (report) {
      setWidgets((prev) => [...prev, report]);
    }
  };

  const handleExport = () => {
    if (report) {
      setExported(exportReport(report, exportFormat));
    }
  };

  return (
    <div>
      <h1>Reporting Dashboard</h1>
      <ReportBuilder config={config} onChange={setConfig} onGenerate={handleGenerate} />
      {report && (
        <section data-testid="report-preview">
          <h2>{report.config.name}</h2>
          <button type="button" onClick={handleAddWidget}>
            Add to dashboard
          </button>
          <label>
            Export format
            <select
              aria-label="Export format"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'csv' | 'json')}
            >
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
            </select>
          </label>
          <button type="button" onClick={handleExport}>
            Export report
          </button>
          {exported && (
            <pre data-testid="export-output">{exported}</pre>
          )}
        </section>
      )}
      <section data-testid="dashboard-widgets">
        {widgets.map((widget, index) => (
          <DashboardWidget key={`${widget.config.name}-${index}`} report={widget} />
        ))}
      </section>
    </div>
  );
}

describe('ReportingDashboard', () => {
  it('renders the report builder', () => {
    render(<ReportingDashboard />);
    expect(screen.getByTestId('report-builder')).toBeInTheDocument();
    expect(screen.getByLabelText('Report name')).toBeInTheDocument();
  });

  it('allows customizing report name', () => {
    render(<ReportingDashboard />);
    const input = screen.getByLabelText('Report name');
    fireEvent.change(input, { target: { value: 'Weekly Growth' } });
    expect(input).toHaveValue('Weekly Growth');
  });

  it('allows selecting metrics', () => {
    render(<ReportingDashboard />);
    const revenue = screen.getByLabelText('revenue');
    fireEvent.click(revenue);
    expect(revenue).toBeChecked();
  });

  it('generates a report with configured parameters', () => {
    render(<ReportingDashboard />);
    fireEvent.change(screen.getByLabelText('Report name'), {
      target: { value: 'Monthly Report' },
    });
    fireEvent.change(screen.getByLabelText('Group by'), {
      target: { value: 'week' },
    });
    fireEvent.click(screen.getByText('Generate report'));
    const preview = screen.getByTestId('report-preview');
    expect(within(preview).getByText('Monthly Report')).toBeInTheDocument();
  });

  it('renders dashboard widgets after adding a report', () => {
    render(<ReportingDashboard />);
    fireEvent.click(screen.getByText('Generate report'));
    fireEvent.click(screen.getByText('Add to dashboard'));
    const widgets = screen.getByTestId('dashboard-widgets');
    expect(within(widgets).getByTestId('dashboard-widget')).toBeInTheDocument();
  });

  it('supports multiple dashboard widgets', () => {
    render(<ReportingDashboard />);
    fireEvent.click(screen.getByText('Generate report'));
    fireEvent.click(screen.getByText('Add to dashboard'));
    fireEvent.click(screen.getByText('Add to dashboard'));
    const widgets = screen.getByTestId('dashboard-widgets');
    expect(within(widgets).getAllByTestId('dashboard-widget')).toHaveLength(2);
  });

  it('exports report as CSV', () => {
    render(<ReportingDashboard />);
    fireEvent.click(screen.getByText('Generate report'));
    fireEvent.click(screen.getByText('Export report'));
    const output = screen.getByTestId('export-output');
    expect(output.textContent).toContain('label,value');
  });

  it('exports report as JSON', () => {
    render(<ReportingDashboard />);
    fireEvent.click(screen.getByText('Generate report'));
    fireEvent.change(screen.getByLabelText('Export format'), {
      target: { value: 'json' },
    });
    fireEvent.click(screen.getByText('Export report'));
    const output = screen.getByTestId('export-output');
    const parsed = JSON.parse(output.textContent || '{}');
    expect(parsed.config).toBeDefined();
    expect(Array.isArray(parsed.rows)).toBe(true);
  });
});
