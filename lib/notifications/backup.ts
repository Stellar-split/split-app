export type FinancialReportFormat = 'pdf' | 'csv' | 'json' | 'xlsx';

export interface FinancialReportSchedule {
  id: string;
  reportType: string;
  format: FinancialReportFormat;
  cron: string;
  recipients: string[];
  enabled: boolean;
  lastRunAt?: string;
  nextRunAt?: string;
}

export interface FinancialReport {
  id: string;
  reportType: string;
  format: FinancialReportFormat;
  generatedAt: string;
  periodStart: string;
  periodEnd: string;
  content: string | Uint8Array;
  filename: string;
}

export interface EmailDeliveryResult {
  reportId: string;
  recipients: string[];
  delivered: boolean;
  messageId?: string;
  error?: string;
}

export interface FinancialReportGenerator {
  generate(params: {
    reportType: string;
    format: FinancialReportFormat;
    periodStart: string;
    periodEnd: string;
  }): Promise<FinancialReport>;
}

export interface EmailSender {
  send(params: {
    to: string[];
    subject: string;
    body: string;
    attachments: Array<{ filename: string; content: string | Uint8Array }>;
  }): Promise<{ messageId: string }>;
}

export interface ReportScheduler {
  schedule(schedule: FinancialReportSchedule): Promise<FinancialReportSchedule>;
  cancel(scheduleId: string): Promise<void>;
  list(): Promise<FinancialReportSchedule[]>;
}

export const SUPPORTED_REPORT_FORMATS: FinancialReportFormat[] = ['pdf', 'csv', 'json', 'xlsx'];

export function isSupportedReportFormat(format: string): format is FinancialReportFormat {
  return (SUPPORTED_REPORT_FORMATS as string[]).includes(format);
}

export function serializeReportContent(
  format: FinancialReportFormat,
  data: Record<string, unknown>
): string {
  switch (format) {
    case 'json':
      return JSON.stringify(data, null, 2);
    case 'csv': {
      const rows = Array.isArray(data.rows) ? (data.rows as Array<Record<string, unknown>>) : [];
      if (rows.length === 0) return '';
      const headers = Object.keys(rows[0]);
      const escape = (v: unknown) => {
        const s = v == null ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      return [
        headers.join(','),
        ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
      ].join('\n');
    }
    case 'pdf':
    case 'xlsx':
    default:
      return JSON.stringify(data);
  }
}

export async function generateFinancialReport(
  generator: FinancialReportGenerator,
  params: {
    reportType: string;
    format: FinancialReportFormat;
    periodStart: string;
    periodEnd: string;
  }
): Promise<FinancialReport> {
  if (!isSupportedReportFormat(params.format)) {
    throw new Error(`Unsupported report format: ${params.format}`);
  }
  return generator.generate(params);
}

export async function deliverReportByEmail(
  sender: EmailSender,
  report: FinancialReport,
  recipients: string[]
): Promise<EmailDeliveryResult> {
  if (!recipients || recipients.length === 0) {
    return { reportId: report.id, recipients: [], delivered: false, error: 'No recipients provided' };
  }
  try {
    const { messageId } = await sender.send({
      to: recipients,
      subject: `Financial Report: ${report.reportType} (${report.periodStart} - ${report.periodEnd})`,
      body: `Attached is the ${report.reportType} report in ${report.format.toUpperCase()} format.`,
      attachments: [{ filename: report.filename, content: report.content }],
    });
    return { reportId: report.id, recipients, delivered: true, messageId };
  } catch (err) {
    return {
      reportId: report.id,
      recipients,
      delivered: false,
      error: err instanceof Error ? err.message : 'Email delivery failed',
    };
  }
}

export async function runScheduledReport(
  schedule: FinancialReportSchedule,
  generator: FinancialReportGenerator,
  sender: EmailSender
): Promise<{ report: FinancialReport; delivery: EmailDeliveryResult }> {
  const now = new Date();
  const periodEnd = now.toISOString();
  const periodStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const report = await generateFinancialReport(generator, {
    reportType: schedule.reportType,
    format: schedule.format,
    periodStart,
    periodEnd,
  });
  const delivery = await deliverReportByEmail(sender, report, schedule.recipients);
  return { report, delivery };
}

export async function notifyBackupFailure(data: any): Promise<void> {}
