"use client";

import { useMemo, useState } from "react";

export type DateRange = { start: Date | null; end: Date | null };

type BaseProps = {
  /** Month shown first. Defaults to the month of the first selected date, or today. */
  initialMonth?: Date;
  /** Earliest selectable day (inclusive). */
  minDate?: Date;
  /** Latest selectable day (inclusive). */
  maxDate?: Date;
  /** Return true to make a day unselectable. */
  isDateDisabled?: (date: Date) => boolean;
  /** 0 = Sunday (default), 1 = Monday. */
  weekStartsOn?: 0 | 1;
  /** BCP 47 locale for month and weekday names. Defaults to "en-US". */
  locale?: string;
  /** Extra classes for the outer container. */
  className?: string;
  /** Accessible name for the calendar. */
  label?: string;
};

type SingleProps = BaseProps & {
  mode?: "single";
  value?: Date | null;
  onChange?: (value: Date | null) => void;
};

type RangeProps = BaseProps & {
  mode: "range";
  value?: DateRange;
  onChange?: (value: DateRange) => void;
};

type MultipleProps = BaseProps & {
  mode: "multiple";
  value?: Date[];
  onChange?: (value: Date[]) => void;
  /** Most dates that can be selected at once. */
  maxSelections?: number;
};

export type CalendarDatePickerProps = SingleProps | RangeProps | MultipleProps;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar-day key, so comparisons ignore time of day and time zones. */
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * CalendarDatePicker — month calendar for picking a single date, a date range,
 * or several individual dates. Works controlled (`value` + `onChange`) or
 * uncontrolled. Every day is a button, so the grid is keyboard-reachable, and
 * each carries its ISO date as its accessible name.
 */
export default function CalendarDatePicker(props: CalendarDatePickerProps) {
  const {
    minDate,
    maxDate,
    isDateDisabled,
    weekStartsOn = 0,
    locale = "en-US",
    className = "",
    label = "Choose a date",
  } = props;
  const mode = props.mode ?? "single";

  const [single, setSingle] = useState<Date | null>(null);
  const [range, setRange] = useState<DateRange>({ start: null, end: null });
  const [multiple, setMultiple] = useState<Date[]>([]);

  const currentSingle = mode === "single" ? ((props as SingleProps).value !== undefined ? (props as SingleProps).value ?? null : single) : null;
  const currentRange = mode === "range" ? (props as RangeProps).value ?? range : range;
  const currentMultiple = mode === "multiple" ? (props as MultipleProps).value ?? multiple : multiple;

  const firstSelected = currentSingle ?? currentRange.start ?? currentMultiple[0] ?? null;
  const [month, setMonth] = useState(() => {
    const base = props.initialMonth ?? firstSelected ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });

  const isDisabled = (date: Date) =>
    (minDate !== undefined && date < startOfDay(minDate)) ||
    (maxDate !== undefined && date > startOfDay(maxDate)) ||
    (isDateDisabled?.(date) ?? false);

  const weeks = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const lead = (first.getDay() - weekStartsOn + 7) % 7;
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const cells: (Date | null)[] = [
      ...Array.from({ length: lead }, () => null),
      ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1)),
    ];
    while (cells.length % 7 !== 0) cells.push(null);
    const rows: (Date | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
    return rows;
  }, [month, weekStartsOn]);

  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { weekday: "short" });
    // 2023-01-01 was a Sunday.
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, 1 + ((i + weekStartsOn) % 7))));
  }, [locale, weekStartsOn]);

  const isSelected = (date: Date) => {
    const key = dateKey(date);
    if (mode === "single") return currentSingle !== null && dateKey(currentSingle) === key;
    if (mode === "range") {
      return (
        (currentRange.start !== null && dateKey(currentRange.start) === key) ||
        (currentRange.end !== null && dateKey(currentRange.end) === key)
      );
    }
    return currentMultiple.some((d) => dateKey(d) === key);
  };

  const isInRange = (date: Date) =>
    mode === "range" &&
    currentRange.start !== null &&
    currentRange.end !== null &&
    date > startOfDay(currentRange.start) &&
    date < startOfDay(currentRange.end);

  const select = (date: Date) => {
    if (isDisabled(date)) return;
    if (mode === "single") {
      const p = props as SingleProps;
      if (p.value === undefined) setSingle(date);
      p.onChange?.(date);
      return;
    }
    if (mode === "range") {
      const p = props as RangeProps;
      const { start, end } = currentRange;
      // First click, or a click after a finished range, starts a new range.
      let next: DateRange;
      if (start === null || end !== null) next = { start: date, end: null };
      else if (date < start) next = { start: date, end: start };
      else next = { start, end: date };
      if (p.value === undefined) setRange(next);
      p.onChange?.(next);
      return;
    }
    const p = props as MultipleProps;
    const key = dateKey(date);
    const exists = currentMultiple.some((d) => dateKey(d) === key);
    if (!exists && p.maxSelections !== undefined && currentMultiple.length >= p.maxSelections) return;
    const next = exists
      ? currentMultiple.filter((d) => dateKey(d) !== key)
      : [...currentMultiple, date].sort((a, b) => a.getTime() - b.getTime());
    if (p.value === undefined) setMultiple(next);
    p.onChange?.(next);
  };

  const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(month);

  return (
    <div className={`inline-block rounded-xl border border-gray-200 dark:border-gray-700 p-3 ${className}`} aria-label={label} role="group">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          aria-label="Previous month"
          className="rounded px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:ring-2 focus-visible:ring-indigo-500"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        >
          ‹
        </button>
        <span className="font-medium" aria-live="polite">{monthLabel}</span>
        <button
          type="button"
          aria-label="Next month"
          className="rounded px-2 py-1 hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:ring-2 focus-visible:ring-indigo-500"
          onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        >
          ›
        </button>
      </div>
      <table role="grid" aria-label={monthLabel} className="border-collapse">
        <thead>
          <tr>
            {weekdays.map((d) => (
              <th key={d} scope="col" className="w-9 text-xs font-normal text-gray-500">{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((date, j) => {
                if (!date) return <td key={j} />;
                const selected = isSelected(date);
                const inRange = isInRange(date);
                const disabled = isDisabled(date);
                return (
                  <td key={j} role="gridcell" aria-selected={selected}>
                    <button
                      type="button"
                      aria-label={dateKey(date)}
                      aria-pressed={selected}
                      data-in-range={inRange || undefined}
                      disabled={disabled}
                      onClick={() => select(date)}
                      className={`h-9 w-9 rounded-lg text-sm focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        selected
                          ? "bg-indigo-600 text-white"
                          : inRange
                            ? "bg-indigo-100 dark:bg-indigo-900/40"
                            : "hover:bg-gray-100 dark:hover:bg-gray-800"
                      } disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      {date.getDate()}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
