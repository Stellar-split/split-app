"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { CollabDoc, Conflict, Peer } from "@/lib/collaboration/collabDoc";

/** The document's values, re-rendering when any client changes them. */
export function useCollabDoc(doc: CollabDoc) {
  const subscribe = useCallback((cb: () => void) => doc.subscribe(cb), [doc]);
  const values = useSyncExternalStore(subscribe, () => doc.snapshot(), () => doc.snapshot());
  const [conflict, setConflict] = useState<Conflict | null>(null);
  useEffect(() => doc.onConflict(setConflict), [doc]);
  return { values, conflict, dismissConflict: () => setConflict(null) };
}

/** Peers present, re-rendering on join, leave and focus changes. */
export function usePeers(doc: CollabDoc): Peer[] {
  const [peers, setPeers] = useState(() => doc.peers());
  useEffect(() => {
    setPeers(doc.peers());
    const off = doc.subscribe(() => setPeers(doc.peers()));
    return () => {
      off();
    };
  }, [doc]);
  return peers;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** PresenceAvatars — who else has the document open, and what they are editing. */
export function PresenceAvatars({ doc }: { doc: CollabDoc }) {
  const peers = usePeers(doc);
  if (peers.length === 0) return null;
  return (
    <ul aria-label="People editing" className="flex -space-x-2">
      {peers.map((p) => (
        <li
          key={p.clientId}
          title={p.editing ? `${p.name} is editing ${p.editing}` : p.name}
          aria-label={p.editing ? `${p.name}, editing ${p.editing}` : p.name}
          className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-semibold text-white"
          style={{ backgroundColor: p.color }}
        >
          <span aria-hidden="true">{initials(p.name)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * CollaborativeField — a text input bound to one field of a shared document.
 * It reports focus as presence, outlines itself in the colour of anyone else
 * editing it, and tells the user when their concurrent edit lost.
 */
export function CollaborativeField({ doc, field, label }: { doc: CollabDoc; field: string; label: string }) {
  const { values, conflict, dismissConflict } = useCollabDoc(doc);
  const peers = usePeers(doc);
  const editors = peers.filter((p) => p.editing === field);
  const id = `collab-${field}`;
  const fieldConflict = conflict?.field === field && conflict.winner !== doc.clientId ? conflict : null;
  const remoteValue = String(values[field] ?? "");
  const [draft, setDraft] = useState(remoteValue);
  const [focused, setFocused] = useState(false);

  // Adopt remote updates when the user is not actively typing, so incoming
  // sync never clobbers in-progress local input.
  useEffect(() => {
    if (!focused) setDraft(remoteValue);
  }, [remoteValue, focused]);

  const commit = useCallback(
    (next: string) => {
      setDraft(next);
      doc.set(field, next);
    },
    [doc, field],
  );

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        value={draft}
        onChange={(e) => commit(e.target.value)}
        onFocus={() => {
          setFocused(true);
          doc.setEditing(field);
        }}
        onBlur={() => {
          setFocused(false);
          setDraft(remoteValue);
          doc.setEditing(null);
        }}
        aria-describedby={editors.length ? `${id}-editors` : undefined}
        className="rounded-lg border px-3 py-2"
        style={editors[0] ? { outline: `2px solid ${editors[0].color}` } : undefined}
      />
      {editors.length > 0 && (
        <p id={`${id}-editors`} className="text-xs text-gray-600">
          {editors.map((p) => p.name).join(", ")} {editors.length === 1 ? "is" : "are"} editing
        </p>
      )}
      {fieldConflict && (
        <p role="alert" className="text-xs text-amber-700">
          Your change “{String(fieldConflict.local)}” was replaced by a concurrent edit.{" "}
          <button type="button" className="underline" onClick={dismissConflict}>
            Dismiss
          </button>
        </p>
      )}
    </div>
  );
}
