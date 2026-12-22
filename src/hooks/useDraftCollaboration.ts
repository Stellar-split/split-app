"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  colorForCollaborator,
  DraftActivityEvent,
  DraftComment,
  DraftCollaborationChannel,
  FieldLock,
  LOCK_TTL,
  PRESENCE_TTL,
  pruneStale,
  type Collaborator,
} from "@/lib/draftCollaboration";

function randomId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

/** A versioned field value used for last-write-wins conflict resolution. */
export interface FieldVersion<T = unknown> {
  value: T;
  timestamp: number;
  version: number;
  collaboratorId: string;
}

/** Wire messages exchanged over the WebSocket sync channel. */
type SyncMessage =
  | { type: "presence"; collaborator: Collaborator }
  | { type: "leave"; collaboratorId: string }
  | { type: "activity"; event: DraftActivityEvent }
  | { type: "comment"; comment: DraftComment }
  | { type: "lock"; lock: FieldLock }
  | { type: "unlock"; field: string; collaboratorId: string }
  | { type: "field"; field: string; entry: FieldVersion }
  | { type: "sync-request"; from: string }
  | { type: "sync-state"; fields: Record<string, FieldVersion>; activity: DraftActivityEvent[]; comments: DraftComment[]; locks: Record<string, FieldLock> };

/** Deterministic total order for concurrent field edits: newer timestamp wins, then higher version, then lexicographic collaboratorId. */
export function compareFieldVersions(a: FieldVersion, b: FieldVersion): number {
  if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
  if (a.version !== b.version) return a.version - b.version;
  if (a.collaboratorId === b.collaboratorId) return 0;
  return a.collaboratorId < b.collaboratorId ? -1 : 1;
}

function resolveSyncUrl(draftId: string): string | null {
  const explicit = process.env.NEXT_PUBLIC_COLLAB_WS_URL;
  if (explicit) {
    const sep = explicit.includes("?") ? "&" : "?";
    return `${explicit}${sep}draftId=${encodeURIComponent(draftId)}`;
  }
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return null;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/api/collab?draftId=${encodeURIComponent(draftId)}`;
}

/**
 * Real-time collaboration for a single invoice draft: presence,
 * field-level locking, an activity feed and inline comments, synced
 * across tabs/windows via BroadcastChannel + localStorage.
 */
export function useDraftCollaboration(draftId: string, displayName?: string) {
  const selfId = useRef(randomId());
  const selfName = displayName?.trim() || `Guest ${selfId.current.slice(0, 4)}`;

  const channel = useMemo(() => new DraftCollaborationChannel(draftId), [draftId]);

  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [activity, setActivity] = useState<DraftActivityEvent[]>(() => channel.getState().activity);
  const [comments, setComments] = useState<DraftComment[]>(() => channel.getState().comments);
  const [locks, setLocks] = useState<Record<string, FieldLock>>(() => channel.getState().locks);
  const [fields, setFields] = useState<Record<string, FieldVersion>>({});
  const [connected, setConnected] = useState(false);

  const fieldsRef = useRef<Record<string, FieldVersion>>({});
  const activityRef = useRef<DraftActivityEvent[]>(activity);
  const commentsRef = useRef<DraftComment[]>(comments);
  const locksRef = useRef<Record<string, FieldLock>>(locks);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttempts = useRef(0);
  const closedByUnmount = useRef(false);

  const broadcast = useCallback(
    (msg: SyncMessage) => {
      channel.send(msg as never);
      const socket = socketRef.current;
      if (socket && socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify(msg));
        } catch {
          // Ignore send failures; the socket close handler will reconnect.
        }
      }
    },
    [channel]
  );

  /** Merge a remote field version using last-write-wins; returns true if the local state changed. */
  const applyFieldVersion = useCallback((field: string, entry: FieldVersion): boolean => {
    const current = fieldsRef.current[field];
    if (current && compareFieldVersions(entry, current) <= 0) return false;
    const next = { ...fieldsRef.current, [field]: entry };
    fieldsRef.current = next;
    setFields(next);
    return true;
  }, []);

  const applySyncState = useCallback(
    (state: { fields: Record<string, FieldVersion>; activity: DraftActivityEvent[]; comments: DraftComment[]; locks: Record<string, FieldLock> }) => {
      for (const [field, entry] of Object.entries(state.fields ?? {})) {
        applyFieldVersion(field, entry);
      }
      if (state.activity?.length) {
        const seen = new Set(activityRef.current.map((e) => e.id));
        const merged = [...activityRef.current, ...state.activity.filter((e) => !seen.has(e.id))]
          .sort((a, b) => a.timestamp - b.timestamp)
          .slice(-50);
        activityRef.current = merged;
        setActivity(merged);
        channel.setState((s) => ({ ...s, activity: merged }));
      }
      if (state.comments?.length) {
        const seen = new Set(commentsRef.current.map((c) => c.id));
        const merged = [...commentsRef.current, ...state.comments.filter((c) => !seen.has(c.id))].sort(
          (a, b) => a.timestamp - b.timestamp
        );
        commentsRef.current = merged;
        setComments(merged);
        channel.setState((s) => ({ ...s, comments: merged }));
      }
      if (state.locks) {
        const merged: Record<string, FieldLock> = { ...locksRef.current };
        for (const [field, lock] of Object.entries(state.locks)) {
          const existing = merged[field];
          if (!existing || lock.acquiredAt > existing.acquiredAt) merged[field] = lock;
        }
        locksRef.current = merged;
        setLocks(merged);
        channel.setState((s) => ({ ...s, locks: merged }));
      }
    },
    [applyFieldVersion, channel]
  );

  const handleMessage = useCallback(
    (msg: SyncMessage) => {
      if (msg.type === "presence") {
        setCollaborators((prev) => {
          const others = prev.filter((c) => c.id !== msg.collaborator.id);
          return [...others, msg.collaborator];
        });
      } else if (msg.type === "leave") {
        setCollaborators((prev) => prev.filter((c) => c.id !== msg.collaboratorId));
      } else if (msg.type === "activity") {
        const seen = activityRef.current.some((e) => e.id === msg.event.id);
        if (seen) return;
        const next = [...activityRef.current, msg.event].sort((a, b) => a.timestamp - b.timestamp).slice(-50);
        activityRef.current = next;
        setActivity(next);
        channel.setState((s) => ({ ...s, activity: next }));
      } else if (msg.type === "comment") {
        if (commentsRef.current.some((c) => c.id === msg.comment.id)) return;
        const next = [...commentsRef.current, msg.comment].sort((a, b) => a.timestamp - b.timestamp);
        commentsRef.current = next;
        setComments(next);
        channel.setState((s) => ({ ...s, comments: next }));
      } else if (msg.type === "lock") {
        const existing = locksRef.current[msg.lock.field];
        if (existing && existing.acquiredAt > msg.lock.acquiredAt) return;
        const next = { ...locksRef.current, [msg.lock.field]: msg.lock };
        locksRef.current = next;
        setLocks(next);
        channel.setState((s) => ({ ...s, locks: next }));
      } else if (msg.type === "unlock") {
        const existing = locksRef.current[msg.field];
        if (!existing || existing.collaboratorId !== msg.collaboratorId) return;
        const next = { ...locksRef.current };
        delete next[msg.field];
        locksRef.current = next;
        setLocks(next);
        channel.setState((s) => ({ ...s, locks: next }));
      } else if (msg.type === "field") {
        const changed = applyFieldVersion(msg.field, msg.entry);
        if (changed) {
          channel.setState((s) => ({ ...s, fields: fieldsRef.current }));
        }
      } else if (msg.type === "sync-request") {
        if (msg.from === selfId.current) return;
        broadcast({
          type: "sync-state",
          fields: fieldsRef.current,
          activity: activityRef.current,
          comments: commentsRef.current,
          locks: locksRef.current,
        });
      } else if (msg.type === "sync-state") {
        applySyncState(msg);
      }
    },
    [applyFieldVersion, applySyncState, broadcast, channel]
  );

  useEffect(() => {
    const self: Collaborator = {
      id: selfId.current,
      name: selfName,
      color: colorForCollaborator(selfId.current),
      lastSeen: Date.now(),
    };
    setCollaborators([self]);
    broadcast({ type: "presence", collaborator: self });

    const heartbeat = setInterval(() => {
      broadcast({
        type: "presence",
        collaborator: { ...self, lastSeen: Date.now() },
      });
      setCollaborators((prev) => pruneStale(prev, PRESENCE_TTL));
      setLocks((prev) => {
        const next: Record<string, FieldLock> = {};
        for (const [field, lock] of Object.entries(prev)) {
          if (Date.now() - lock.acquiredAt < LOCK_TTL) next[field] = lock;
        }
        locksRef.current = next;
        return next;
      });
    }, 5000);

    const unsubscribe = channel.subscribe((msg) => handleMessage(msg as SyncMessage));

    // WebSocket transport for cross-device sync, with automatic reconnect.
    closedByUnmount.current = false;
    const connect = () => {
      const url = resolveSyncUrl(draftId);
      if (!url || typeof WebSocket === "undefined") return;
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch {
        return;
      }
      socketRef.current = socket;
      socket.onopen = () => {
        reconnectAttempts.current = 0;
        setConnected(true);
        socket.send(JSON.stringify({ type: "presence", collaborator: { ...self, lastSeen: Date.now() } }));
        socket.send(JSON.stringify({ type: "sync-request", from: selfId.current }));
      };
      socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(typeof event.data === "string" ? event.data : String(event.data)) as SyncMessage;
          if (parsed && typeof parsed === "object" && "type" in parsed) handleMessage(parsed);
        } catch {
          // Ignore malformed frames.
        }
      };
      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        setConnected(false);
        if (closedByUnmount.current) return;
        const delay = Math.min(1000 * 2 ** reconnectAttempts.current, 15000);
        reconnectAttempts.current += 1;
        reconnectTimer.current = setTimeout(connect, delay);
      };
      socket.onerror = () => {
        try {
          socket.close();
        } catch {
          // no-op
        }
      };
    };
    connect();

    const handleUnload = () => broadcast({ type: "leave", collaboratorId: selfId.current });
    window.addEventListener("beforeunload", handleUnload);

    return () => {
      closedByUnmount.current = true;
      clearInterval(heartbeat);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      unsubscribe();
      handleUnload();
      window.removeEventListener("beforeunload", handleUnload);
      const socket = socketRef.current;
      socketRef.current = null;
      if (socket) {
        try {
          socket.close();
        } catch {
          // no-op
        }
      }
      channel.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, draftId]);

  const postActivity = useCallback(
    (message: string) => {
      const event: DraftActivityEvent = {
        id: randomId(),
        collaboratorId: selfId.current,
        collaboratorName: selfName,
        message,
        timestamp: Date.now(),
      };
      broadcast({ type: "activity", event });
    },
    [broadcast, selfName]
  );

  const postComment = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      const comment: DraftComment = {
        id: randomId(),
        collaboratorId: selfId.current,
        collaboratorName: selfName,
        text: text.trim(),
        timestamp: Date.now(),
      };
      broadcast({ type: "comment", comment });
    },
    [broadcast, selfName]
  );

  /** Attempt to acquire an editing lock on a field. Returns whether it was granted to this collaborator. */
  const acquireLock = useCallback(
    (field: string) => {
      const existing = locks[field];
      if (existing && existing.collaboratorId !== selfId.current && Date.now() - existing.acquiredAt < LOCK_TTL) {
        return false;
      }
      const lock: FieldLock = {
        field,
        collaboratorId: selfId.current,
        collaboratorName: selfName,
        acquiredAt: Date.now(),
      };
      broadcast({ type: "lock", lock });
      return true;
    },
    [broadcast, locks, selfName]
  );

  const releaseLock = useCallback(
    (field: string) => {
      broadcast({ type: "unlock", field, collaboratorId: selfId.current });
    },
    [broadcast]
  );

  /**
   * Publishes a field edit with a monotonically increasing version. Concurrent edits
   * from other clients are merged using last-write-wins (timestamp, then version, then
   * collaborator id) so every client converges on the same value.
   */
  const updateField = useCallback(
    <T,>(field: string, value: T, timestamp: number = Date.now()): FieldVersion<T> => {
      const current = fieldsRef.current[field];
      const entry: FieldVersion<T> = {
        value,
        timestamp,
        version: (current?.version ?? 0) + 1,
        collaboratorId: selfId.current,
      };
      const next = { ...fieldsRef.current, [field]: entry as FieldVersion };
      fieldsRef.current = next;
      setFields(next);
      channel.setState((s) => ({ ...s, fields: next }));
      broadcast({ type: "field", field, entry: entry as FieldVersion });
      return entry;
    },
    [broadcast, channel]
  );

  /** Resolves a conflict by keeping the most recently edited value and logging it to the activity feed. */
  const resolveConflict = useCallback(
    <T,>(field: string, localValue: T, localTimestamp: number, remoteValue: T, remoteTimestamp: number): T => {
      const remoteWins = remoteTimestamp > localTimestamp;
      const winner = remoteWins ? remoteValue : localValue;
      const entry: FieldVersion<T> = {
        value: winner,
        timestamp: Math.max(localTimestamp, remoteTimestamp),
        version: (fieldsRef.current[field]?.version ?? 0) + 1,
        collaboratorId: selfId.current,
      };
      const next = { ...fieldsRef.current, [field]: entry as FieldVersion };
      fieldsRef.current = next;
      setFields(next);
      channel.setState((s) => ({ ...s, fields: next }));
      broadcast({ type: "field", field, entry: entry as FieldVersion });
      postActivity(
        `Resolved conflicting edits on "${field}" — kept the ${
          remoteWins ? "most recent remote" : "local"
        } change`
      );
      return winner;
    },
    [broadcast, channel, postActivity]
  );

  return {
    selfId: selfId.current,
    collaborators: pruneStale(collaborators, PRESENCE_TTL),
    activity,
    comments,
    locks,
    fields,
    connected,
    postActivity,
    postComment,
    acquireLock,
    releaseLock,
    updateField,
    resolveConflict,
    isLockedByOther: (field: string) => {
      const lock = locks[field];
      return !!lock && lock.collaboratorId !== selfId.current && Date.now() - lock.acquiredAt < LOCK_TTL;
    },
  };
}
