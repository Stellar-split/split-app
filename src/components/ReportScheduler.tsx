"use client";

import { useState, type FormEvent } from "react";
import {
  REPORT_FORMATS,
  REPORT_FREQUENCIES,
  createSchedule,
  parseRecipients,
  validateEmailConfig,
  type ReportFormat,
  type ReportFrequency,
  type ReportSchedule,
} from "@/lib/reportScheduling";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * ReportScheduler — form for scheduling a report to be emailed on a
 * frequency, plus a list of existing schedules with their next run and
 * delivery history.
 */
export default function ReportScheduler({
  schedules,
  onSave,
  onToggle,
  now = () => new Date(),
}: {
  schedules: ReportSchedule[];
  onSave: (schedule: ReportSchedule) => void;
  onToggle?: (id: string, active: boolean) => void;
  now?: () => Date;
}) {
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<ReportFrequency>("weekly");
  const [hour, setHour] = useState(9);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [recipients, setRecipients] = useState("");
  const [subject, setSubject] = useState("");
  const [format, setFormat] = useState<ReportFormat>("pdf");
  const [errors, setErrors] = useState<string[]>([]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const email = { recipients: parseRecipients(recipients), subject, format };
    const problems = [...(name.trim() ? [] : ["Report name is required."]), ...validateEmailConfig(email)];
    setErrors(problems);
    if (problems.length > 0) return;
    onSave(
      createSchedule(
        {
          name: name.trim(),
          frequency,
          hour,
          ...(frequency === "weekly" ? { dayOfWeek } : {}),
          ...(frequency === "monthly" || frequency === "quarterly" ? { dayOfMonth } : {}),
          email,
        },
        now(),
      ),
    );
    setName("");
    setRecipients("");
    setSubject("");
  };

  const field = "w-full rounded-lg border border-gray-300 dark:border-gray-600 bg-transparent px-3 py-2";

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} noValidate aria-label="Schedule a report" className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          Report name
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Frequency
          <select className={field} value={frequency} onChange={(e) => setFrequency(e.target.value as ReportFrequency)}>
            {REPORT_FREQUENCIES.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
        </label>
        {frequency === "weekly" && (
          <label className="flex flex-col gap-1 text-sm">
            Day of week
            <select className={field} value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
            </select>
          </label>
        )}
        {(frequency === "monthly" || frequency === "quarterly") && (
          <label className="flex flex-col gap-1 text-sm">
            Day of month
            <input type="number" min={1} max={31} className={field} value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))} />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm">
          Hour (UTC)
          <input type="number" min={0} max={23} className={field} value={hour} onChange={(e) => setHour(Number(e.target.value))} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">
          Recipients
          <input className={field} placeholder="finance@example.com, cfo@example.com" value={recipients} onChange={(e) => setRecipients(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Email subject
          <input className={field} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Format
          <select className={field} value={format} onChange={(e) => setFormat(e.target.value as ReportFormat)}>
            {REPORT_FORMATS.map((f) => <option key={f} value={f}>{f.toUpperCase()}</option>)}
          </select>
        </label>
        {errors.length > 0 && (
          <ul role="alert" className="sm:col-span-2 text-sm text-red-600">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        <button type="submit" className="sm:col-span-2 rounded-lg bg-indigo-600 px-4 py-2 text-white hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500">
          Schedule report
        </button>
      </form>

      <ul aria-label="Scheduled reports" className="flex flex-col gap-3">
        {schedules.map((s) => {
          const last = s.deliveries[0];
          return (
            <li key={s.id} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{s.name}</span>
                {onToggle && (
                  <button type="button" className="underline" onClick={() => onToggle(s.id, !s.active)}>
                    {s.active ? `Pause ${s.name}` : `Resume ${s.name}`}
                  </button>
                )}
              </div>
              <p>
                {REPORT_FREQUENCIES.find((f) => f.value === s.frequency)?.label} · {s.email.recipients.join(", ")}
              </p>
              <p>{s.active ? `Next run: ${s.nextRunAt}` : "Paused"}</p>
              <p data-testid={`delivery-${s.id}`}>
                {last
                  ? last.status === "sent"
                    ? `Last delivery: sent ${last.at}`
                    : `Last delivery: failed ${last.at} (${last.error})`
                  : "Not delivered yet"}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
