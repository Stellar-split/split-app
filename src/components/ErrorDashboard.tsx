"use client";

import { useEffect, useReducer, useState } from "react";
import type { ErrorTracker, LogLevel } from "@/lib/errorTracker";

const LEVELS: LogLevel[] = ["error", "warn", "info", "debug"];

/**
 * ErrorDashboard — live view of an error tracker: log counts per level,
 * error groups by frequency, and recent logs filtered by level.
 */
export default function ErrorDashboard({ tracker, recentLimit = 20 }: { tracker: ErrorTracker; recentLimit?: number }) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [level, setLevel] = useState<LogLevel | "all">("all");
  useEffect(() => {
    const off = tracker.subscribe(refresh);
    return () => {
      off();
    };
  }, [tracker]);

  const summary = tracker.logSummary();
  const groups = tracker.groups();
  const recent = tracker.logs(level === "all" ? undefined : level).slice(-recentLimit).reverse();

  return (
    <section aria-label="Error dashboard" className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LEVELS.map((l) => (
          <div key={l} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
            <dt className="text-xs uppercase text-gray-500">{l}</dt>
            <dd className="text-xl font-semibold" data-testid={`count-${l}`}>
              {summary[l]}
            </dd>
          </div>
        ))}
      </dl>

      <table className="w-full text-sm">
        <caption className="text-left font-semibold">Errors by frequency</caption>
        <thead>
          <tr>
            <th scope="col" className="text-left">Error</th>
            <th scope="col" className="text-right">Count</th>
            <th scope="col" className="text-right">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {groups.length === 0 ? (
            <tr>
              <td colSpan={3}>No errors captured.</td>
            </tr>
          ) : (
            groups.map((g) => (
              <tr key={g.fingerprint}>
                <td>
                  {g.level === "fatal" && <span className="mr-1 rounded bg-red-600 px-1 text-xs text-white">fatal</span>}
                  {g.name}: {g.message}
                </td>
                <td className="text-right">{g.count}</td>
                <td className="text-right">{new Date(g.lastSeen).toISOString()}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <label className="flex items-center gap-2 text-sm">
        Log level
        <select value={level} onChange={(e) => setLevel(e.target.value as LogLevel | "all")} className="rounded border border-gray-300 px-2 py-1">
          <option value="all">All</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <ul aria-label="Recent logs" className="font-mono text-xs">
        {recent.map((entry, i) => (
          <li key={`${entry.at}-${i}`}>
            [{entry.level}] {entry.message}
          </li>
        ))}
      </ul>
    </section>
  );
}
