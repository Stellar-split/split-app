"use client";

import { useMemo, useState } from "react";

export type ScheduleItemStatus = "paid" | "upcoming" | "pending" | "overdue";
export type ScheduleViewMode = "timeline" | "list";
export type ScheduleSortOrder = "asc" | "desc";

export interface PaymentScheduleItem {
  id: string;
  label: string;
  dueDate: string; // ISO date YYYY-MM-DD or ISO timestamp
  amount: number;
  asset?: string;
  status: ScheduleItemStatus;
  paidAt?: string;
}

export interface PaymentScheduleSummary {
  totalScheduled: number;
  totalPaid: number;
  totalUpcoming: number;
  upcomingCount: number;
  overdueCount: number;
  nextPayment: PaymentScheduleItem | null;
}

export function summarizePaymentSchedule(
  items: PaymentScheduleItem[],
): PaymentScheduleSummary {
  const sortedAsc = [...items].sort(
    (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime(),
  );

  let totalScheduled = 0;
  let totalPaid = 0;
  let totalUpcoming = 0;
  let upcomingCount = 0;
  let overdueCount = 0;

  for (const item of sortedAsc) {
    totalScheduled += item.amount;
    if (item.status === "paid") {
      totalPaid += item.amount;
    } else {
      totalUpcoming += item.amount;
      upcomingCount += 1;
      if (item.status === "overdue") {
        overdueCount += 1;
      }
    }
  }

  const nextPayment =
    sortedAsc.find((item) => item.status === "upcoming" || item.status === "pending") ??
    sortedAsc.find((item) => item.status === "overdue") ??
    null;

  return {
    totalScheduled,
    totalPaid,
    totalUpcoming,
    upcomingCount,
    overdueCount,
    nextPayment,
  };
}

export interface PaymentScheduleDisplayProps {
  items: PaymentScheduleItem[];
  defaultAsset?: string;
  initialViewMode?: ScheduleViewMode;
  initialSortOrder?: ScheduleSortOrder;
  onSelectPayment?: (item: PaymentScheduleItem) => void;
}

const STATUS_BADGE_CLASSES: Record<ScheduleItemStatus, string> = {
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  upcoming: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  overdue: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export default function PaymentScheduleDisplay({
  items,
  defaultAsset = "USDC",
  initialViewMode = "timeline",
  initialSortOrder = "asc",
  onSelectPayment,
}: PaymentScheduleDisplayProps) {
  const [viewMode, setViewMode] = useState<ScheduleViewMode>(initialViewMode);
  const [sortOrder, setSortOrder] = useState<ScheduleSortOrder>(initialSortOrder);
  const [statusFilter, setStatusFilter] = useState<ScheduleItemStatus | "all">("all");
  const [showPaid, setShowPaid] = useState(true);
  const [compact, setCompact] = useState(false);

  const summary = useMemo(() => summarizePaymentSchedule(items), [items]);

  const upcomingItems = useMemo(
    () =>
      [...items]
        .filter((i) => i.status !== "paid")
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()),
    [items],
  );

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (!showPaid && item.status === "paid") return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      return true;
    });

    return filtered.sort((a, b) => {
      const diff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      return sortOrder === "asc" ? diff : -diff;
    });
  }, [items, showPaid, statusFilter, sortOrder]);

  return (
    <section
      aria-label="Payment schedule"
      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            Payment Schedule
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {items.length} scheduled payment{items.length === 1 ? "" : "s"} ·{" "}
            {summary.totalPaid.toFixed(2)} {defaultAsset} paid of{" "}
            {summary.totalScheduled.toFixed(2)} {defaultAsset}
          </p>
        </div>

        {/* Customization controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Schedule view mode" className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 p-0.5">
            {(["timeline", "list"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize ${
                  viewMode === mode
                    ? "bg-indigo-600 text-white"
                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as ScheduleItemStatus | "all")
            }
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-1 text-xs"
          >
            <option value="all">All statuses</option>
            <option value="upcoming">Upcoming</option>
            <option value="pending">Pending</option>
            <option value="overdue">Overdue</option>
            <option value="paid">Paid</option>
          </select>

          <button
            type="button"
            aria-label="Toggle sort order"
            onClick={() => setSortOrder((s) => (s === "asc" ? "desc" : "asc"))}
            className="rounded-lg border border-gray-200 dark:border-gray-700 px-2.5 py-1 text-xs font-medium"
          >
            {sortOrder === "asc" ? "Earliest first" : "Latest first"}
          </button>

          <label className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showPaid}
              onChange={(e) => setShowPaid(e.target.checked)}
            />
            Show paid
          </label>

          <label className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={compact}
              onChange={(e) => setCompact(e.target.checked)}
            />
            Compact
          </label>
        </div>
      </div>

      {/* Upcoming payments highlight */}
      <div
        aria-label="Upcoming payments"
        className="rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-3 flex flex-wrap items-center justify-between gap-2"
      >
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            Upcoming Payments ({upcomingItems.length})
          </h4>
          {summary.nextPayment ? (
            <p className="text-xs text-gray-700 dark:text-gray-200 mt-0.5">
              Next due: <strong>{summary.nextPayment.label}</strong> on{" "}
              {summary.nextPayment.dueDate} ({summary.nextPayment.amount.toFixed(2)}{" "}
              {summary.nextPayment.asset ?? defaultAsset})
            </p>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              All scheduled payments are settled.
            </p>
          )}
        </div>
        <div className="text-right">
          <span className="text-xs text-gray-500 dark:text-gray-400 block">
            Remaining
          </span>
          <span data-testid="upcoming-total" className="text-sm font-mono font-semibold text-gray-900 dark:text-white">
            {summary.totalUpcoming.toFixed(2)} {defaultAsset}
          </span>
        </div>
      </div>

      {/* Schedule items */}
      {visibleItems.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 py-4 text-center">
          No scheduled payments match the selected filters.
        </p>
      ) : viewMode === "timeline" ? (
        <ol
          aria-label="Payment timeline"
          className="relative border-l-2 border-gray-200 dark:border-gray-700 ml-3 space-y-3 pl-5"
        >
          {visibleItems.map((item) => (
            <li
              key={item.id}
              data-testid={`timeline-item-${item.id}`}
              className={`relative rounded-lg border border-gray-200 dark:border-gray-700 ${
                compact ? "p-2" : "p-3"
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute -left-[27px] top-3.5 h-3 w-3 rounded-full border-2 border-white dark:border-gray-900 bg-indigo-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPayment?.(item)}
                    className="text-sm font-medium text-gray-900 dark:text-white hover:underline text-left"
                  >
                    {item.label}
                  </button>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Due {item.dueDate}
                    {item.paidAt ? ` · Paid ${item.paidAt}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-semibold text-gray-900 dark:text-white">
                    {item.amount.toFixed(2)} {item.asset ?? defaultAsset}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${STATUS_BADGE_CLASSES[item.status]}`}
                  >
                    {item.status}
                  </span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <ul aria-label="Payment list" className="divide-y divide-gray-200 dark:divide-gray-700">
          {visibleItems.map((item) => (
            <li
              key={item.id}
              data-testid={`list-item-${item.id}`}
              className={`flex items-center justify-between gap-2 ${
                compact ? "py-1.5" : "py-2.5"
              }`}
            >
              <div>
                <button
                  type="button"
                  onClick={() => onSelectPayment?.(item)}
                  className="text-sm font-medium text-gray-900 dark:text-white hover:underline text-left"
                >
                  {item.label}
                </button>
                <span className="block text-xs text-gray-500 dark:text-gray-400">
                  {item.dueDate}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-mono font-semibold text-gray-900 dark:text-white">
                  {item.amount.toFixed(2)} {item.asset ?? defaultAsset}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${STATUS_BADGE_CLASSES[item.status]}`}
                >
                  {item.status}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
