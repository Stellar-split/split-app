import {
  SUPPORTED_REPORT_FORMATS,
  computeNextRunAt,
  createReportSchedule,
  deliverReportByEmail,
  generateFinancialReport,
  isScheduleDue,
  serializeReport,
} from '../lib/financialReports';

describe('financial reports generation', () => {
  const sections = [
    {
      name: 'Revenue',
      rows: [
        { month: 'Jan', amount: 1000 },
        { month: 'Feb', amount: 1500 },
      ],
    },
  ];

  it('generates a financial report', () => {
    const report = generateFinancialReport({ title: 'Q1 Report', format: 'json', sections });
    expect(report.title).toBe('Q1 Report');
    expect(report.format).toBe('json');
    expect(report.sections).toHaveLength(1);
    expect(report.id).toMatch(/^report_/);
  });

  it('supports multiple report formats', () => {
    expect(SUPPORTED_REPORT_FORMATS).toEqual(['pdf', 'csv', 'json', 'xlsx']);
    for (const format of SUPPORTED_REPORT_FORMATS) {
      const report = generateFinancialReport({ title: 'Report', format, sections });
      expect(serializeReport(report).length).toBeGreaterThan(0);
    }
  });

  it('serializes CSV reports with headers and rows', () => {
    const report = generateFinancialReport({ title: 'CSV Report', format: 'csv', sections });
    const csv = serializeReport(report);
    expect(csv).toContain('# Revenue');
    expect(csv).toContain('month,amount');
    expect(csv).toContain('Jan,1000');
  });

  it('serializes JSON reports', () => {
    const report = generateFinancialReport({ title: 'JSON Report', format: 'json', sections });
    const parsed = JSON.parse(serializeReport(report));
    expect(parsed.title).toBe('JSON Report');
    expect(parsed.sections[0].rows).toHaveLength(2);
  });

  it('rejects unsupported formats', () => {
    expect(() =>
      generateFinancialReport({ title: 'Bad', format: 'doc' as never, sections }),
    ).toThrow('Unsupported report format');
  });

  it('creates schedules and computes next run dates', () => {
    const from = new Date('2024-01-01T00:00:00.000Z');
    const schedule = createReportSchedule({
      reportTitle: 'Monthly Report',
      format: 'pdf',
      frequency: 'monthly',
      recipients: ['finance@example.com'],
      from,
    });
    expect(schedule.nextRunAt).toBe(computeNextRunAt('monthly', from));
    expect(isScheduleDue(schedule, new Date('2024-01-15T00:00:00.000Z'))).toBe(false);
    expect(isScheduleDue(schedule, new Date('2024-02-02T00:00:00.000Z'))).toBe(true);
  });

  it('requires recipients for schedules', () => {
    expect(() =>
      createReportSchedule({
        reportTitle: 'Report',
        format: 'csv',
        frequency: 'weekly',
        recipients: [],
      }),
    ).toThrow('At least one recipient is required');
  });

  it('delivers generated reports by email', async () => {
    const report = generateFinancialReport({ title: 'Email Report', format: 'pdf', sections });
    const send = jest.fn().mockResolvedValue(undefined);
    const result = await deliverReportByEmail(report, ['finance@example.com'], { send });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0].to).toEqual(['finance@example.com']);
    expect(send.mock.calls[0][0].subject).toContain('Email Report');
    expect(result.delivered).toBe(true);
    expect(result.reportId).toBe(report.id);
  });
});
