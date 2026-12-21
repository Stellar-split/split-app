"use client";

import { useEffect, useReducer, useState } from "react";
import { VersionConflictError, type Change, type Json, type VersionStore } from "@/lib/versionControl";

const KIND_STYLES: Record<Change["kind"], string> = {
  added: "text-green-700 dark:text-green-400",
  removed: "text-red-700 dark:text-red-400",
  changed: "text-amber-700 dark:text-amber-400",
};

const show = (value: Json | undefined) => (value === undefined ? "—" : typeof value === "string" ? value : JSON.stringify(value));

/**
 * VersionControlPanel — the history of a `VersionStore`: every version with
 * author, time and message; a comparison of any two versions; and rollback
 * behind a confirmation that lists what will change.
 */
export default function VersionControlPanel<T extends Json>({
  store,
  user,
  formatTime = (ms) => new Date(ms).toISOString(),
}: {
  store: VersionStore<T>;
  user: string;
  formatTime?: (ms: number) => string;
}) {
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const off = store.subscribe(refresh);
    return () => {
      off();
    };
  }, [store]);

  const history = store.history();
  const head = store.head.number;
  const [compareFrom, setCompareFrom] = useState<number | null>(null);
  // The version to restore, and the head the user reviewed the changes against.
  const [confirming, setConfirming] = useState<{ number: number; basedOn: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const changes = compareFrom !== null ? store.compare(compareFrom, head) : [];
  const rollbackChanges = confirming !== null ? store.compare(confirming.basedOn, confirming.number) : [];

  return (
    <section aria-label="Version history" className="flex flex-col gap-4">
      <ol className="flex flex-col gap-2">
        {history.map((v) => (
          <li key={v.number} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 text-sm" aria-current={v.number === head ? "true" : undefined}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">
                Version {v.number}
                {v.number === head && <span className="ml-2 rounded bg-indigo-600 px-1.5 text-xs text-white">Current</span>}
              </span>
              <span className="text-gray-500">
                {v.author} · <time dateTime={new Date(v.createdAt).toISOString()}>{formatTime(v.createdAt)}</time>
              </span>
            </div>
            <p>{v.message}</p>
            {v.number !== head && (
              <div className="mt-2 flex gap-3">
                <button type="button" className="underline" onClick={() => setCompareFrom(v.number)}>
                  Compare version {v.number} with current
                </button>
                <button type="button" className="underline" onClick={() => setConfirming({ number: v.number, basedOn: head })}>
                  Restore version {v.number}
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>

      {compareFrom !== null && (
        <div role="region" aria-label={`Changes from version ${compareFrom} to ${head}`}>
          <h3 className="font-semibold">
            Changes from version {compareFrom} to {head}
          </h3>
          {changes.length === 0 ? (
            <p>No differences.</p>
          ) : (
            <ul className="font-mono text-xs">
              {changes.map((c) => (
                <li key={c.path} className={KIND_STYLES[c.kind]}>
                  {c.kind} {c.path}: {show(c.before)} → {show(c.after)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {confirming !== null && (
        <div role="alertdialog" aria-modal="true" aria-labelledby="rollback-title" className="rounded-lg border border-amber-400 p-3">
          <h3 id="rollback-title" className="font-semibold">
            Restore version {confirming.number}?
          </h3>
          <p className="text-sm">This adds a new version; nothing in the history is deleted. It will change:</p>
          <ul className="font-mono text-xs">
            {rollbackChanges.map((c) => (
              <li key={c.path}>
                {c.path}: {show(c.before)} → {show(c.after)}
              </li>
            ))}
          </ul>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="rounded bg-amber-600 px-3 py-1 text-white"
              onClick={() => {
                try {
                  // Refused if anyone committed after the user reviewed the changes.
                  store.rollback(confirming.number, user, confirming.basedOn);
                  setError(null);
                } catch (e) {
                  setError(e instanceof VersionConflictError ? e.message : String(e));
                }
                setConfirming(null);
                setCompareFrom(null);
              }}
            >
              Restore
            </button>
            <button type="button" className="rounded border px-3 py-1" onClick={() => setConfirming(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
