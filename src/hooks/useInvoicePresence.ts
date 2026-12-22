'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { CoCreatorPresence, InvoiceSectionFocus, PresenceHeartbeat } from '@/types/presence';

interface UseInvoicePresenceOptions {
  invoiceId: string;
  userId: string;
  displayName: string;
  enabled?: boolean;
}

interface UseInvoicePresenceResult {
  presenceRoster: CoCreatorPresence[];
  currentFocusedSection: InvoiceSectionFocus;
  updateFocusedSection: (section: InvoiceSectionFocus) => void;
  isConnected: boolean;
  error: string | null;
}

const HEARTBEAT_INTERVAL = 5_000; // 5 seconds
const INACTIVE_TIMEOUT = 10_000; // 10 seconds

export function useInvoicePresence(
  options: UseInvoicePresenceOptions
): UseInvoicePresenceResult {
  const { invoiceId, userId, displayName, enabled = true } = options;

  const [presenceRoster, setPresenceRoster] = useState<CoCreatorPresence[]>([]);
  const [currentFocusedSection, setCurrentFocusedSection] = useState<InvoiceSectionFocus>('details');
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const heartbeatIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mountedRef = useRef(true);
  const reconnectDelayRef = useRef(1_000);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHeartbeatRef = useRef<number>(0);
  const focusedSectionRef = useRef<InvoiceSectionFocus>('details');

  const buildHeartbeat = useCallback(
    (): PresenceHeartbeat => ({
      userId,
      displayName,
      focusedSection: focusedSectionRef.current,
      timestamp: Date.now(),
    }),
    [userId, displayName]
  );

  const sendHeartbeat = useCallback(() => {
    if (!enabled || !mountedRef.current) return;

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    try {
      ws.send(JSON.stringify({ type: 'heartbeat', payload: buildHeartbeat() }));
      lastHeartbeatRef.current = Date.now();
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      const errorMsg = err instanceof Error ? err.message : String(err);
      setError(errorMsg);
    }
  }, [enabled, buildHeartbeat]);

  const pruneStalePresence = useCallback(() => {
    const cutoff = Date.now() - INACTIVE_TIMEOUT;
    setPresenceRoster((prev) => {
      const next = prev.filter((entry) => {
        const ts = entry.lastSeen ?? entry.timestamp ?? 0;
        return ts >= cutoff;
      });
      return next.length === prev.length ? prev : next;
    });
  }, []);

  const handleMessage = useCallback(
    (event: MessageEvent) => {
      if (!mountedRef.current) return;

      let data: unknown;
      try {
        data = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
      } catch {
        return;
      }

      if (!data || typeof data !== 'object') return;
      const message = data as {
        type?: string;
        active?: CoCreatorPresence[];
        presence?: CoCreatorPresence[];
        payload?: { active?: CoCreatorPresence[]; presence?: CoCreatorPresence[] };
      };

      const roster =
        message.active ??
        message.presence ??
        message.payload?.active ??
        message.payload?.presence;

      if (Array.isArray(roster)) {
        const cutoff = Date.now() - INACTIVE_TIMEOUT;
        const fresh = roster.filter((entry) => {
          const ts = entry.lastSeen ?? entry.timestamp ?? Date.now();
          return ts >= cutoff;
        });
        setPresenceRoster(fresh);
        setError(null);
      }
    },
    []
  );

  const connect = useCallback(() => {
    if (!enabled || !mountedRef.current) return;
    if (typeof WebSocket === 'undefined') {
      setError('WebSocket is not available in this environment');
      setIsConnected(false);
      return;
    }

    const existing = wsRef.current;
    if (
      existing &&
      (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol =
      typeof window !== 'undefined' && window.location?.protocol === 'https:' ? 'wss:' : 'ws:';
    const host =
      typeof window !== 'undefined' && window.location?.host
        ? window.location.host
        : 'localhost';
    const url = `${protocol}//${host}/api/presence/${invoiceId}?userId=${encodeURIComponent(
      userId
    )}`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      setError(errorMsg);
      setIsConnected(false);
      return;
    }

    wsRef.current = ws;

    ws.onopen = () => {
      if (!mountedRef.current || wsRef.current !== ws) return;
      setIsConnected(true);
      setError(null);
      reconnectDelayRef.current = 1_000;
      sendHeartbeat();
    };

    ws.onmessage = handleMessage;

    ws.onerror = () => {
      if (!mountedRef.current || wsRef.current !== ws) return;
      setError('Presence WebSocket error');
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (!mountedRef.current) return;
      setIsConnected(false);

      if (!enabled) return;

      const delay = reconnectDelayRef.current;
      reconnectDelayRef.current = Math.min(delay * 2, 30_000);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        connect();
      }, delay);
    };
  }, [enabled, invoiceId, userId, sendHeartbeat, handleMessage]);

  // Main effect: connect, start heartbeat, prune stale presence
  useEffect(() => {
    if (!enabled) {
      setIsConnected(false);
      return;
    }

    mountedRef.current = true;
    reconnectDelayRef.current = 1_000;

    connect();

    heartbeatIntervalRef.current = setInterval(() => {
      sendHeartbeat();
      pruneStalePresence();
    }, HEARTBEAT_INTERVAL);

    return () => {
      mountedRef.current = false;
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'disconnect', payload: buildHeartbeat() }));
          }
          ws.close();
        } catch {
          // ignore close errors during teardown
        }
      }
    };
  }, [enabled, connect, sendHeartbeat, pruneStalePresence, buildHeartbeat]);

  const updateFocusedSection = useCallback(
    (section: InvoiceSectionFocus) => {
      focusedSectionRef.current = section;
      setCurrentFocusedSection(section);
      sendHeartbeat();
    },
    [sendHeartbeat]
  );

  return {
    presenceRoster,
    currentFocusedSection,
    updateFocusedSection,
    isConnected,
    error,
  };
}
