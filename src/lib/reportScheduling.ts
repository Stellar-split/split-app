/**
 * Report scheduling and email delivery.
 *
 * All times are UTC so a schedule fires at the same instant whatever the
 * browser's or server's time zone.
 */

export type ReportFrequency = "daily" | "weekly" | "monthly" | "quarterly";
export type ReportFormat = "pdf" | "csv" | "xlsx";

export const REPORT_FREQUENCIES: { value: ReportFrequency; label: string }[] = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
];

export const REPORT_FORMATS: ReportFormat[] = ["pdf", "csv", "xlsx"];

/** Most recipients one schedule may email. */
export const MAX_RECIPIENTS = 20;

export interface ScheduleTiming {
  frequency: ReportFrequency;
  /** Hour of day, 0-23 UTC. */
  hour: number;
  /** 0 = Sunday … 6 = Saturday. Used by weekly schedules. */
  dayOfWeek?: number;
  /** 1-31; clamped to the month's last day. Used by monthly and quarterly schedules. */
  dayOfMonth?: number;
}

export interface EmailConfig {
  recipients: string[];
  subject: string;
  format: ReportFormat;
}

export type DeliveryStatus = "sent" | "failed";

export interface DeliveryRecord {
  at: string;
  status: DeliveryStatus;
  recipients: string[];
  error?: string;
}

export interface ReportSchedule extends ScheduleTiming {
  id: string;
  name: string;
  email: EmailConfig;
  active: boolean;
  nextRunAt: string;
  deliveries: DeliveryRecord[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

function atDay(year: number, month: number, day: number, hour: number): Date {
  return new Date(Date.UTC(year, month, Math.min(day, daysInMonth(year, month)), hour));
}

/** The first run strictly after `from` for the given timing. */
export function computeNextRun(timing: ScheduleTiming, from: Date): Date {
  const { frequency, hour } = timing;
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth();
  const d = from.getUTCDate();

  if (frequency === "daily") {
    const today = new Date(Date.UTC(y, m, d, hour));
    return today > from ? today : new Date(Date.UTC(y, m, d + 1, hour));
  }
  if (frequency === "weekly") {
    const target = timing.dayOfWeek ?? 1;
    const ahead = (target - from.getUTCDay() + 7) % 7;
    const candidate = new Date(Date.UTC(y, m, d + ahead, hour));
    return candidate > from ? candidate : new Date(Date.UTC(y, m, d + ahead + 7, hour));
  }
  const day = timing.dayOfMonth ?? 1;
  const step = frequency === "monthly" ? 1 : 3;
  // Quarterly runs fall in Jan/Apr/Jul/Oct.
  let month = frequency === "monthly" ? m : m - (m % 3);
  let candidate = atDay(y, month, day, hour);
  while (candidate <= from) {
    month += step;
    candidate = atDay(y + Math.floor(month / 12), ((month % 12) + 12) % 12, day, hour);
  }
  return candidate;
}

/** Problems with an email configuration; empty when it can be delivered. */
export function validateEmailConfig(config: EmailConfig): string[] {
  const errors: string[] = [];
  if (config.recipients.length === 0) errors.push("Add at least one recipient.");
  if (config.recipients.length > MAX_RECIPIENTS) errors.push(`At most ${MAX_RECIPIENTS} recipients.`);
  const invalid = config.recipients.filter((r) => !EMAIL_RE.test(r));
  if (invalid.length > 0) errors.push(`Invalid email address: ${invalid.join(", ")}`);
  if (!config.subject.trim()) errors.push("Subject is required.");
  if (!REPORT_FORMATS.includes(config.format)) errors.push(`Unsupported format: ${config.format}`);
  return errors;
}

/** Splits a comma/semicolon/whitespace-separated recipient list, trimmed and de-duplicated. */
export function parseRecipients(input: string): string[] {
  const seen = new Set<string>();
  for (const part of input.split(/[,;\s]+/)) {
    const email = part.trim().toLowerCase();
    if (email) seen.add(email);
  }
  return [...seen];
}

let counter = 0;

export function createSchedule(
  input: ScheduleTiming & { name: string; email: EmailConfig },
  now: Date = new Date(),
): ReportSchedule {
  const errors = validateEmailConfig(input.email);
  if (errors.length > 0) throw new Error(errors.join(" "));
  if (!Number.isInteger(input.hour) || input.hour < 0 || input.hour > 23) throw new Error("Hour must be 0-23.");
  return {
    ...input,
    id: `schedule-${now.getTime()}-${++counter}`,
    active: true,
    nextRunAt: computeNextRun(input, now).toISOString(),
    deliveries: [],
  };
}

export const isDue = (schedule: ReportSchedule, now: Date) =>
  schedule.active && new Date(schedule.nextRunAt) <= now;

/** Sends one report. Resolve on success; reject to record a failed delivery. */
export type ReportSender = (schedule: ReportSchedule) => Promise<void>;

/**
 * Delivers every due schedule, records each attempt in its history, and moves
 * it to its next run. A failed delivery is recorded and does not stop the
 * others; it is not retried until the next run.
 */
export async function runDueSchedules(
  schedules: ReportSchedule[],
  now: Date,
  send: ReportSender,
): Promise<ReportSchedule[]> {
  return Promise.all(
    schedules.map(async (schedule) => {
      if (!isDue(schedule, now)) return schedule;
      let record: DeliveryRecord;
      try {
        await send(schedule);
        record = { at: now.toISOString(), status: "sent", recipients: schedule.email.recipients };
      } catch (error) {
        record = {
          at: now.toISOString(),
          status: "failed",
          recipients: schedule.email.recipients,
          error: error instanceof Error ? error.message : String(error),
        };
      }
      return {
        ...schedule,
        nextRunAt: computeNextRun(schedule, now).toISOString(),
        deliveries: [record, ...schedule.deliveries],
      };
    }),
  );
}
