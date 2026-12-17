export type ReminderChannel = 'email' | 'sms' | 'push';

export interface InvoiceReminder {
  id: string;
  invoiceId: string;
  dueDate: string;
  scheduleAt: string;
  channel: ReminderChannel;
  message?: string;
  status: 'scheduled' | 'sent' | 'failed' | 'cancelled';
  sentAt?: string;
  attempts: number;
  lastError?: string;
}

export interface ReminderSetupInput {
  invoiceId: string;
  dueDate: string;
  channel?: ReminderChannel;
  message?: string;
  offsetDays?: number;
}

export interface ReminderDispatchResult {
  reminderId: string;
  delivered: boolean;
  error?: string;
}

export type ReminderNotifier = (reminder: InvoiceReminder) => Promise<void>;

const reminders = new Map<string, InvoiceReminder>();
let notifier: ReminderNotifier | null = null;
let sequence = 0;

function nextId(): string {
  sequence += 1;
  return `reminder-${Date.now()}-${sequence}`;
}

function computeScheduleAt(dueDate: string, offsetDays: number): string {
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) {
    throw new Error(`Invalid due date: ${dueDate}`);
  }
  due.setDate(due.getDate() - offsetDays);
  return due.toISOString();
}

export function setReminderNotifier(fn: ReminderNotifier | null): void {
  notifier = fn;
}

export function setupInvoiceReminder(input: ReminderSetupInput): InvoiceReminder {
  if (!input.invoiceId) {
    throw new Error('invoiceId is required');
  }
  const offsetDays = input.offsetDays ?? 3;
  const reminder: InvoiceReminder = {
    id: nextId(),
    invoiceId: input.invoiceId,
    dueDate: input.dueDate,
    scheduleAt: computeScheduleAt(input.dueDate, offsetDays),
    channel: input.channel ?? 'email',
    message: input.message,
    status: 'scheduled',
    attempts: 0,
  };
  reminders.set(reminder.id, reminder);
  return reminder;
}

export function updateReminderSchedule(
  reminderId: string,
  scheduleAt: string,
  channel?: ReminderChannel,
): InvoiceReminder {
  const reminder = reminders.get(reminderId);
  if (!reminder) {
    throw new Error(`Reminder not found: ${reminderId}`);
  }
  if (Number.isNaN(new Date(scheduleAt).getTime())) {
    throw new Error(`Invalid schedule date: ${scheduleAt}`);
  }
  reminder.scheduleAt = new Date(scheduleAt).toISOString();
  if (channel) {
    reminder.channel = channel;
  }
  if (reminder.status === 'cancelled') {
    reminder.status = 'scheduled';
  }
  return reminder;
}

export function cancelReminder(reminderId: string): InvoiceReminder {
  const reminder = reminders.get(reminderId);
  if (!reminder) {
    throw new Error(`Reminder not found: ${reminderId}`);
  }
  reminder.status = 'cancelled';
  return reminder;
}

export function getReminder(reminderId: string): InvoiceReminder | undefined {
  return reminders.get(reminderId);
}

export function listReminders(invoiceId?: string): InvoiceReminder[] {
  const all = Array.from(reminders.values());
  return invoiceId ? all.filter((r) => r.invoiceId === invoiceId) : all;
}

export function getReminderHistory(invoiceId: string): InvoiceReminder[] {
  return listReminders(invoiceId).sort(
    (a, b) => new Date(a.scheduleAt).getTime() - new Date(b.scheduleAt).getTime(),
  );
}

export async function dispatchDueReminders(
  now: Date = new Date(),
): Promise<ReminderDispatchResult[]> {
  const results: ReminderDispatchResult[] = [];
  const due = Array.from(reminders.values()).filter(
    (r) => r.status === 'scheduled' && new Date(r.scheduleAt).getTime() <= now.getTime(),
  );
  for (const reminder of due) {
    reminder.attempts += 1;
    try {
      if (notifier) {
        await notifier(reminder);
      }
      reminder.status = 'sent';
      reminder.sentAt = now.toISOString();
      reminder.lastError = undefined;
      results.push({ reminderId: reminder.id, delivered: true });
    } catch (err) {
      reminder.status = 'failed';
      reminder.lastError = err instanceof Error ? err.message : String(err);
      results.push({
        reminderId: reminder.id,
        delivered: false,
        error: reminder.lastError,
      });
    }
  }
  return results;
}

export function clearReminders(): void {
  reminders.clear();
}

export async function registerBackupScheduler(config: any): Promise<void> {}
