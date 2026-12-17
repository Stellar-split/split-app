export const BENCHMARK_MIN_SAMPLE_SIZE = 5;

export interface BenchmarkInput {
  invoiceCount: number;
  successfulInvoices: number;
  totalRaised: number;
}

export interface BenchmarkMetric {
  key: "completionRate" | "raisedPerInvoice";
  label: string;
  value: number;
  unit: "%" | "USDC";
  percentile: number;
  benchmarkMedian: number;
  direction: "higher" | "neutral";
}

export interface BenchmarkReport {
  generatedAt: string;
  sampleSize: number;
  referenceModel: string;
  metrics: BenchmarkMetric[];
}

export interface ComparisonEntry {
  id: string;
  label: string;
  input: BenchmarkInput;
}

export interface ComparisonMetricRow {
  key: BenchmarkMetric["key"];
  label: string;
  unit: BenchmarkMetric["unit"];
  direction: BenchmarkMetric["direction"];
  benchmarkMedian: number;
  values: Array<{
    id: string;
    label: string;
    value: number;
    percentile: number;
    deltaFromMedian: number;
  }>;
  leaderId: string | null;
}

export interface ComparisonResult {
  generatedAt: string;
  referenceModel: string;
  entries: Array<{
    id: string;
    label: string;
    report: BenchmarkReport;
  }>;
  rows: ComparisonMetricRow[];
}

export interface BenchmarkVisualization {
  metricKey: BenchmarkMetric["key"];
  label: string;
  unit: BenchmarkMetric["unit"];
  value: number;
  benchmarkMedian: number;
  percentile: number;
  barPercent: number;
  medianPercent: number;
  percentilePercent: number;
}

export const INDUSTRY_PAYMENT_REFERENCE = {
  lateInvoicePercent: 60,
  averageDaysLate: 6,
  smeAverageDaysLate: 4.3,
  source: "https://grow.exim.gov/blog/key-facts-and-figures-on-late-invoice-payments",
  sourceDate: "2017-05-11",
} as const;

type PercentileAnchor = { percentile: number; value: number };

const REFERENCE_MODEL = "Illustrative B2B baseline v1";

const COMPLETION_RATE_REFERENCE: PercentileAnchor[] = [
  { percentile: 0, value: 0 },
  { percentile: 10, value: 50 },
  { percentile: 25, value: 65 },
  { percentile: 50, value: 75 },
  { percentile: 75, value: 85 },
  { percentile: 90, value: 95 },
  { percentile: 100, value: 100 },
];

const RAISED_PER_INVOICE_REFERENCE: PercentileAnchor[] = [
  { percentile: 0, value: 0 },
  { percentile: 10, value: 20 },
  { percentile: 25, value: 75 },
  { percentile: 50, value: 200 },
  { percentile: 75, value: 600 },
  { percentile: 90, value: 2000 },
  { percentile: 100, value: 20000 },
];

function interpolatePercentile(value: number, anchors: PercentileAnchor[]): number {
  if (value <= anchors[0].value) return anchors[0].percentile;
  const last = anchors[anchors.length - 1];
  if (value >= last.value) return last.percentile;

  for (let index = 1; index < anchors.length; index++) {
    const lower = anchors[index - 1];
    const upper = anchors[index];
    if (value <= upper.value) {
      const ratio = (value - lower.value) / (upper.value - lower.value);
      return lower.percentile + ratio * (upper.percentile - lower.percentile);
    }
  }

  return last.percentile;
}

function safeNumber(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

export function buildBenchmarkReport(input: BenchmarkInput, generatedAt = new Date()): BenchmarkReport | null {
  if (
    !Number.isInteger(input.invoiceCount) ||
    input.invoiceCount < BENCHMARK_MIN_SAMPLE_SIZE ||
    !Number.isInteger(input.successfulInvoices) ||
    input.successfulInvoices < 0 ||
    input.successfulInvoices > input.invoiceCount ||
    !safeNumber(input.totalRaised)
  ) {
    return null;
  }

  const completionRate = (input.successfulInvoices / input.invoiceCount) * 100;
  const raisedPerInvoice = input.totalRaised / input.invoiceCount;

  return {
    generatedAt: generatedAt.toISOString(),
    sampleSize: input.invoiceCount,
    referenceModel: REFERENCE_MODEL,
    metrics: [
      {
        key: "completionRate",
        label: "Invoice completion rate",
        value: completionRate,
        unit: "%",
        percentile: interpolatePercentile(completionRate, COMPLETION_RATE_REFERENCE),
        benchmarkMedian: 75,
        direction: "higher",
      },
      {
        key: "raisedPerInvoice",
        label: "Raised per invoice",
        value: raisedPerInvoice,
        unit: "USDC",
        percentile: interpolatePercentile(raisedPerInvoice, RAISED_PER_INVOICE_REFERENCE),
        benchmarkMedian: 200,
        direction: "neutral",
      },
    ],
  };
}

export function anonymizeBenchmarkReport(report: BenchmarkReport): BenchmarkReport {
  return {
    generatedAt: report.generatedAt,
    sampleSize: report.sampleSize,
    referenceModel: report.referenceModel,
    metrics: report.metrics.map((metric) => ({
      key: metric.key,
      label: metric.label,
      value: Number(metric.value.toFixed(2)),
      unit: metric.unit,
      percentile: Math.round(metric.percentile),
      benchmarkMedian: metric.benchmarkMedian,
      direction: metric.direction,
    })),
  };
}

export function compareBenchmarks(
  entries: ComparisonEntry[],
  generatedAt = new Date(),
): ComparisonResult | null {
  if (entries.length < 2) return null;

  const reports: ComparisonResult["entries"] = [];
  for (const entry of entries) {
    const report = buildBenchmarkReport(entry.input, generatedAt);
    if (!report) return null;
    reports.push({ id: entry.id, label: entry.label, report });
  }

  const metricKeys = reports[0].report.metrics.map((metric) => metric.key);
  const rows: ComparisonMetricRow[] = metricKeys.map((key) => {
    const firstMetric = reports[0].report.metrics.find((metric) => metric.key === key)!;
    const values = reports.map(({ id, label, report }) => {
      const metric = report.metrics.find((item) => item.key === key)!;
      return {
        id,
        label,
        value: metric.value,
        percentile: metric.percentile,
        deltaFromMedian: metric.value - metric.benchmarkMedian,
      };
    });

    let leaderId: string | null = null;
    if (firstMetric.direction === "higher") {
      leaderId = values.reduce((best, current) => (current.value > best.value ? current : best)).id;
    }

    return {
      key,
      label: firstMetric.label,
      unit: firstMetric.unit,
      direction: firstMetric.direction,
      benchmarkMedian: firstMetric.benchmarkMedian,
      values,
      leaderId,
    };
  });

  return {
    generatedAt: generatedAt.toISOString(),
    referenceModel: REFERENCE_MODEL,
    entries: reports,
    rows,
  };
}

export function buildBenchmarkVisualization(report: BenchmarkReport): BenchmarkVisualization[] {
  return report.metrics.map((metric) => {
    const scaleMax = Math.max(metric.value, metric.benchmarkMedian, 1);
    return {
      metricKey: metric.key,
      label: metric.label,
      unit: metric.unit,
      value: metric.value,
      benchmarkMedian: metric.benchmarkMedian,
      percentile: metric.percentile,
      barPercent: Math.min(100, (metric.value / scaleMax) * 100),
      medianPercent: Math.min(100, (metric.benchmarkMedian / scaleMax) * 100),
      percentilePercent: Math.max(0, Math.min(100, metric.percentile)),
    };
  });
}
