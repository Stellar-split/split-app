export type FinancialReportFormat = 'pdf' | 'csv' | 'xlsx' | 'json';

export interface FinancialReportSchedule {
  id: string;
  name: string;
  format: FinancialReportFormat;
  cron: string;
  recipients: string[];
  enabled: boolean;
  lastRunAt?: Date;
  nextRunAt?: Date;
}

export interface FinancialReportData {
  title: string;
  periodStart: Date;
  periodEnd: Date;
  rows: Array<Record<string, string | number>>;
  summary?: Record<string, string | number>;
}

export interface GeneratedFinancialReport {
  scheduleId: string;
  format: FinancialReportFormat;
  filename: string;
  content: string;
  generatedAt: Date;
}

export interface EmailDeliveryResult {
  scheduleId: string;
  recipients: string[];
  delivered: boolean;
  error?: string;
}

export interface FinancialReportSchedulerConfig {
  schedules?: FinancialReportSchedule[];
  generateReport: (schedule: FinancialReportSchedule) => Promise<FinancialReportData>;
  sendEmail?: (report: GeneratedFinancialReport, recipients: string[]) => Promise<void>;
  now?: () => Date;
}

const SUPPORTED_FORMATS: FinancialReportFormat[] = ['pdf', 'csv', 'xlsx', 'json'];

function escapeCsvValue(value: string | number): string {
  const text = String(value);
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function formatFinancialReport(
  data: FinancialReportData,
  format: FinancialReportFormat
): string {
  if (!SUPPORTED_FORMATS.includes(format)) {
    throw new Error(`Unsupported financial report format: ${format}`);
  }

  if (format === 'json') {
    return JSON.stringify(
      {
        title: data.title,
        periodStart: data.periodStart.toISOString(),
        periodEnd: data.periodEnd.toISOString(),
        summary: data.summary ?? {},
        rows: data.rows,
      },
      null,
      2
    );
  }

  const headers = data.rows.length > 0 ? Object.keys(data.rows[0]) : [];
  const lines: string[] = [];

  if (format === 'csv') {
    lines.push(headers.map(escapeCsvValue).join(','));
    for (const row of data.rows) {
      lines.push(headers.map((header) => escapeCsvValue(row[header] ?? '')).join(','));
    }
    return lines.join('\n');
  }

  // pdf and xlsx are represented as tab-delimited text payloads for downstream renderers.
  lines.push(headers.join('\t'));
  for (const row of data.rows) {
    lines.push(headers.map((header) => String(row[header] ?? '')).join('\t'));
  }
  return lines.join('\n');
}

export async function generateFinancialReport(
  schedule: FinancialReportSchedule,
  generateReport: (schedule: FinancialReportSchedule) => Promise<FinancialReportData>
): Promise<GeneratedFinancialReport> {
  const data = await generateReport(schedule);
  const content = formatFinancialReport(data, schedule.format);
  const extension = schedule.format === 'xlsx' ? 'xlsx' : schedule.format;
  const filename = `${schedule.name.replace(/[^a-z0-9-_]+/gi, '_').toLowerCase()}.${extension}`;

  return {
    scheduleId: schedule.id,
    format: schedule.format,
    filename,
    content,
    generatedAt: new Date(),
  };
}

export async function deliverFinancialReportByEmail(
  report: GeneratedFinancialReport,
  recipients: string[],
  sendEmail?: (report: GeneratedFinancialReport, recipients: string[]) => Promise<void>
): Promise<EmailDeliveryResult> {
  if (recipients.length === 0) {
    return {
      scheduleId: report.scheduleId,
      recipients,
      delivered: false,
      error: 'No recipients configured',
    };
  }

  if (!sendEmail) {
    return {
      scheduleId: report.scheduleId,
      recipients,
      delivered: false,
      error: 'Email delivery is not configured',
    };
  }

  try {
    await sendEmail(report, recipients);
    return {
      scheduleId: report.scheduleId,
      recipients,
      delivered: true,
    };
  } catch (error) {
    return {
      scheduleId: report.scheduleId,
      recipients,
      delivered: false,
      error: error instanceof Error ? error.message : 'Email delivery failed',
    };
  }
}

export async function runFinancialReportSchedule(
  schedule: FinancialReportSchedule,
  config: FinancialReportSchedulerConfig
): Promise<{ report: GeneratedFinancialReport; delivery: EmailDeliveryResult }> {
  const report = await generateFinancialReport(schedule, config.generateReport);
  const delivery = await deliverFinancialReportByEmail(
    report,
    schedule.recipients,
    config.sendEmail
  );
  return { report, delivery };
}

export async function registerBackupScheduler(
  config: FinancialReportSchedulerConfig
): Promise<void> {
  const schedules = config.schedules ?? [];
  const now = config.now ? config.now() : new Date();

  for (const schedule of schedules) {
    if (!schedule.enabled) {
      continue;
    }
    schedule.lastRunAt = now;
    await runFinancialReportSchedule(schedule, config);
  }
}
