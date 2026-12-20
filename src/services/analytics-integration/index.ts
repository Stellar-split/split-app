/**
 * Analytics integration: wraps the root AnalyticsClient (analytics-client.ts) with
 * typed event tracking, user identification and simple reporting.
 * Stand-in: the underlying client is a no-op stub; events are also kept in memory.
 */
import { createAnalyticsClient, type AnalyticsClient } from '../../../analytics-client';

export interface TrackedEvent {
  name: string;
  properties: Record<string, unknown>;
  userId?: string;
  timestamp: number;
}

export interface AnalyticsReport {
  total: number;
  uniqueUsers: number;
  byEvent: Record<string, number>;
}

export interface AnalyticsIntegration {
  track(name: string, properties?: Record<string, unknown>): TrackedEvent;
  identify(userId: string, traits?: Record<string, unknown>): void;
  getEvents(): TrackedEvent[];
  getUser(userId: string): Record<string, unknown> | undefined;
  report(range?: { from?: number; to?: number }): AnalyticsReport;
  flush(): void;
}

export function createAnalyticsIntegration(
  client: AnalyticsClient = createAnalyticsClient(),
  now: () => number = Date.now,
): AnalyticsIntegration {
  const events: TrackedEvent[] = [];
  const users = new Map<string, Record<string, unknown>>();
  let current: string | undefined;
  return {
    track(name, properties = {}) {
      if (!name) throw new Error('Event name required');
      const ev: TrackedEvent = { name, properties, userId: current, timestamp: now() };
      events.push(ev);
      client.track(name, { ...properties, userId: current });
      return ev;
    },
    identify(userId, traits = {}) {
      if (!userId) throw new Error('userId required');
      current = userId;
      users.set(userId, { ...(users.get(userId) ?? {}), ...traits });
    },
    getEvents: () => [...events],
    getUser: (id) => users.get(id),
    report({ from = -Infinity, to = Infinity } = {}) {
      const sel = events.filter((e) => e.timestamp >= from && e.timestamp <= to);
      const byEvent: Record<string, number> = {};
      sel.forEach((e) => { byEvent[e.name] = (byEvent[e.name] ?? 0) + 1; });
      return { total: sel.length, uniqueUsers: new Set(sel.map((e) => e.userId).filter(Boolean)).size, byEvent };
    },
    flush: () => client.flush(),
  };
}
