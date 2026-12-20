/**
 * Error tracking and structured logging.
 *
 * - Capture: `captureException`, plus global `error` / `unhandledrejection`
 *   handlers via `install()`.
 * - Reporting: events are scrubbed of secrets, queued and sent to a transport
 *   in batches; a failed send keeps them for the next flush.
 * - Aggregation: errors are grouped by fingerprint (error type, message with
 *   ids/numbers normalised, top stack frame); logs are kept in a bounded
 *   buffer and recent ones ride along on each error as breadcrumbs.
 * - Dashboard data: `groups()` and `logSummary()` feed `ErrorDashboard`.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";
const LEVEL_ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

export interface LogEntry {
  level: LogLevel;
  message: string;
  at: number;
  context?: Record<string, unknown>;
}

export interface ErrorEvent {
  id: string;
  fingerprint: string;
  name: string;
  message: string;
  stack?: string;
  level: "error" | "fatal";
  at: number;
  release?: string;
  tags: Record<string, string>;
  extra?: Record<string, unknown>;
  breadcrumbs: LogEntry[];
}

export interface ErrorGroup {
  fingerprint: string;
  name: string;
  message: string;
  count: number;
  firstSeen: number;
  lastSeen: number;
  level: ErrorEvent["level"];
}

export interface ErrorTrackerOptions {
  /** Sends a batch of events. Reject to keep them queued for the next flush. */
  transport?: (events: ErrorEvent[]) => Promise<void> | void;
  release?: string;
  /** Logs below this level are dropped. Defaults to "info". */
  minLevel?: LogLevel;
  maxLogs?: number;
  maxBreadcrumbs?: number;
  /** Most events held while the transport is failing. Defaults to 100. */
  maxQueue?: number;
  /** Also write logs to the console. Defaults to false. */
  console?: boolean;
  now?: () => number;
}

const REDACTIONS: [RegExp, string][] = [
  // Stellar secret seeds must never leave the device.
  [/\bS[A-Z2-7]{55}\b/g, "[secret-key]"],
  [/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [token]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]"],
];

/** Removes secret keys, bearer tokens and email addresses from text. */
export function scrub(text: string): string {
  return REDACTIONS.reduce((s, [re, sub]) => s.replace(re, sub), text);
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrub(value);
  if (depth > 4 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k, /secret|password|token|seed|mnemonic/i.test(k) ? "[redacted]" : scrubValue(v, depth + 1)]),
  );
}

/**
 * Replaces ids and numbers so "Invoice 123 not found", "Invoice 456 not found"
 * and "Invoice <uuid> not found" group together. Every kind of id becomes the
 * same token, since one code path can be hit with numeric ids and UUIDs alike.
 */
function normaliseMessage(message: string): string {
  return message
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>")
    .replace(/\bG[A-Z2-7]{55}\b/g, "<account>")
    .replace(/\b0x[0-9a-f]+\b/gi, "<id>")
    .replace(/\d+(\.\d+)?/g, "<id>");
}

function topFrame(stack?: string): string {
  const frame = stack?.split("\n").find((line) => /^\s*at\s/.test(line));
  return frame ? frame.trim().replace(/:\d+:\d+\)?$/, "") : "";
}

export function fingerprint(name: string, message: string, stack?: string): string {
  return [name, normaliseMessage(message), topFrame(stack)].join("|");
}

function toError(value: unknown): Error {
  if (value instanceof Error) return value;
  if (typeof value === "string") return new Error(value);
  try {
    return new Error(JSON.stringify(value));
  } catch {
    return new Error(String(value));
  }
}

let sequence = 0;

export function createErrorTracker(options: ErrorTrackerOptions = {}) {
  const {
    transport,
    release,
    minLevel = "info",
    maxLogs = 500,
    maxBreadcrumbs = 20,
    maxQueue = 100,
    now = () => Date.now(),
  } = options;
  const logs: LogEntry[] = [];
  const groupMap = new Map<string, ErrorGroup>();
  let queue: ErrorEvent[] = [];
  let flushing: Promise<number> | null = null;
  const subscribers = new Set<() => void>();
  const notify = () => subscribers.forEach((fn) => fn());

  function log(level: LogLevel, message: string, context?: Record<string, unknown>) {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[minLevel]) return;
    const entry: LogEntry = { level, message: scrub(message), at: now(), ...(context ? { context: scrubValue(context) as Record<string, unknown> } : {}) };
    logs.push(entry);
    if (logs.length > maxLogs) logs.splice(0, logs.length - maxLogs);
    if (options.console) console[level](entry.message, entry.context ?? "");
    notify();
  }

  function captureException(
    error: unknown,
    capture: { level?: ErrorEvent["level"]; tags?: Record<string, string>; extra?: Record<string, unknown> } = {},
  ): ErrorEvent {
    const err = toError(error);
    const message = scrub(err.message);
    const stack = err.stack ? scrub(err.stack) : undefined;
    const event: ErrorEvent = {
      id: `err-${now()}-${++sequence}`,
      fingerprint: fingerprint(err.name, message, stack),
      name: err.name,
      message,
      stack,
      level: capture.level ?? "error",
      at: now(),
      ...(release ? { release } : {}),
      tags: capture.tags ?? {},
      ...(capture.extra ? { extra: scrubValue(capture.extra) as Record<string, unknown> } : {}),
      breadcrumbs: logs.slice(-maxBreadcrumbs),
    };

    const group = groupMap.get(event.fingerprint);
    if (group) {
      group.count++;
      group.lastSeen = event.at;
      if (event.level === "fatal") group.level = "fatal";
    } else {
      groupMap.set(event.fingerprint, {
        fingerprint: event.fingerprint,
        name: event.name,
        message,
        count: 1,
        firstSeen: event.at,
        lastSeen: event.at,
        level: event.level,
      });
    }

    if (transport) {
      queue.push(event);
      if (queue.length > maxQueue) queue.splice(0, queue.length - maxQueue);
    }
    log("error", `${event.name}: ${message}`, { eventId: event.id });
    return event;
  }

  /** Sends everything queued. Resolves with the number sent; on failure they stay queued. */
  function flush(): Promise<number> {
    if (flushing) return flushing;
    if (!transport || queue.length === 0) return Promise.resolve(0);
    const batch = queue;
    queue = [];
    flushing = (async () => {
      try {
        await transport(batch);
        return batch.length;
      } catch {
        queue = [...batch, ...queue].slice(-maxQueue);
        return 0;
      } finally {
        flushing = null;
      }
    })();
    return flushing;
  }

  /** Captures uncaught errors and unhandled promise rejections. Returns an uninstall. */
  function install(target: Window = window) {
    const onError = (e: Event) => {
      const ev = e as Event & { error?: unknown; message?: string };
      captureException(ev.error ?? ev.message ?? "Unknown error", { level: "fatal", tags: { mechanism: "onerror" } });
    };
    const onRejection = (e: Event) => {
      captureException((e as Event & { reason?: unknown }).reason, { tags: { mechanism: "unhandledrejection" } });
    };
    target.addEventListener("error", onError);
    target.addEventListener("unhandledrejection", onRejection);
    return () => {
      target.removeEventListener("error", onError);
      target.removeEventListener("unhandledrejection", onRejection);
    };
  }

  return {
    captureException,
    flush,
    install,
    logger: {
      debug: (m: string, c?: Record<string, unknown>) => log("debug", m, c),
      info: (m: string, c?: Record<string, unknown>) => log("info", m, c),
      warn: (m: string, c?: Record<string, unknown>) => log("warn", m, c),
      error: (m: string, c?: Record<string, unknown>) => log("error", m, c),
    },
    /** Error groups, most frequent first. */
    groups: (): ErrorGroup[] => [...groupMap.values()].sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen),
    logs: (level?: LogLevel): LogEntry[] => (level ? logs.filter((l) => l.level === level) : [...logs]),
    logSummary: (): Record<LogLevel, number> =>
      logs.reduce((acc, l) => ((acc[l.level] += 1), acc), { debug: 0, info: 0, warn: 0, error: 0 }),
    pending: () => queue.length,
    subscribe(fn: () => void) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
  };
}

export type ErrorTracker = ReturnType<typeof createErrorTracker>;
