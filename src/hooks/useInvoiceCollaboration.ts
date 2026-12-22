"use client";

import { useEffect, useRef, useCallback, useState } from "react";

interface RemoteCursor {
  address: string;
  field: string;
  color: string;
  timestamp: number;
}

interface RemotePresence {
  address: string;
  online: boolean;
  color: string;
  timestamp: number;
}

const COLOR_PALETTE = [
  "#6366f1",
  "#22d3ee",
  "#f59e0b",
  "#10b981",
  "#f43f5e",
  "#a78bfa",
  "#fb923c",
  "#34d399",
];

function colorForAddress(address: string): string {
  let hash = 0;
  for (let i = 0; i < address.length; i++) {
    hash = ((hash * 31) + address.charCodeAt(i)) >>> 0;
  }
  return COLOR_PALETTE[hash % COLOR_PALETTE.length];
}

interface UseInvoiceCollaborationOptions {
  invoiceId: string;
  currentAddress: string | null;
  hasWritePermission: boolean;
  onPermissionDenied?: () => void;
}

interface UseInvoiceCollaborationResult {
  remoteCursors: RemoteCursor[];
  remotePresence: RemotePresence[];
  isConnected: boolean;
  connectionError: string | null;
  focusedField: string | null;
  setFocusedField: (field: string | null) => void;
  emitFieldBlur: () => void;
}

const RECONNECT_BASE_MS = 1_000;
const RECONNECT_MAX_MS = 30_000;
const CURSOR_TTL_MS = 5_000;
const PRESENCE_TTL_MS = 10_000;

export function useInvoiceCollaboration({
  invoiceId,
  currentAddress,
  hasWritePermission,
  onPermissionDenied,
}: UseInvoiceCollaborationOptions): UseInvoiceCollaborationResult {
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursor[]>([]);
  const [remotePresence, setRemotePresence] = useState<RemotePresence[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [focusedField, setFocusedFieldState] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const mountedRef = useRef(true);
  const hasWriteRef = useRef(hasWritePermission);
  const isConnectedRef = useRef(false);

  hasWriteRef.current = hasWritePermission;
  isConnectedRef.current = isConnected;

  const sendMessage = useCallback((payload: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  const setFocusedField = useCallback((field: string | null) => {
    setFocusedFieldState(field);
    if (field && currentAddress) {
      sendMessage({ type: "cursor", address: currentAddress, field });
    }
  }, [currentAddress, sendMessage]);

  const emitFieldBlur = useCallback(() => {
    if (!currentAddress) return;
    setFocusedFieldState(null);
    sendMessage({ type: "cursor", address: currentAddress, field: "" });
  }, [currentAddress, sendMessage]);

  const connect = useCallback(() => {
    if (!currentAddress) return;
    if (socketRef.current) {
      socketRef.current.onopen = null;
      socketRef.current.onmessage = null;
      socketRef.current.onerror = null;
      socketRef.current.onclose = null;
      socketRef.current.close();
      socketRef.current = null;
    }

    if (!hasWriteRef.current) {
      setConnectionError("You do not have write permission for this invoice");
      onPermissionDenied?.();
      return;
    }

    const protocol =
      typeof window !== "undefined" && window.location.protocol === "https:"
        ? "wss:"
        : "ws:";
    const host =
      typeof window !== "undefined" && window.location.host
        ? window.location.host
        : "localhost";
    const url = `${protocol}//${host}/api/collab/${invoiceId}?address=${encodeURIComponent(
      currentAddress
    )}`;

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch (err) {
      setConnectionError(
        err instanceof Error ? err.message : "Failed to open collaboration socket"
      );
      return;
    }
    socketRef.current = socket;

    socket.onopen = () => {
      if (!mountedRef.current) return;
      setIsConnected(true);
      setConnectionError(null);
      reconnectAttemptRef.current = 0;

      sendMessage({ type: "presence", address: currentAddress, online: true });
    };

    socket.onmessage = (event) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(event.data);
        if (data.type === "cursor") {
          if (data.address === currentAddress) return;
          setRemoteCursors((prev) => {
            const filtered = prev.filter(
              (c) => c.address !== data.address && Date.now() - c.timestamp < CURSOR_TTL_MS
            );
            if (data.field) {
              filtered.push({
                address: data.address,
                field: data.field,
                color: colorForAddress(data.address),
                timestamp: data.timestamp,
              });
            }
            return filtered;
          });
        } else if (data.type === "presence") {
          if (data.address === currentAddress) return;
          setRemotePresence((prev) => {
            const filtered = prev.filter(
              (p) => p.address !== data.address && Date.now() - p.timestamp < PRESENCE_TTL_MS
            );
            if (data.online) {
              filtered.push({
                address: data.address,
                online: true,
                color: colorForAddress(data.address),
                timestamp: Date.now(),
              });
            }
            return filtered;
          });
        }
      } catch {}
    };

    socket.onerror = () => {
      if (!mountedRef.current) return;
      setConnectionError("Collaboration connection error");
    };

    socket.onclose = () => {
      if (!mountedRef.current) return;
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setIsConnected(false);

      const delay = Math.min(
        RECONNECT_BASE_MS * Math.pow(2, reconnectAttemptRef.current),
        RECONNECT_MAX_MS
      );
      reconnectAttemptRef.current += 1;

      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      reconnectTimeoutRef.current = setTimeout(() => {
        if (mountedRef.current) {
          connect();
        }
      }, delay);
    };
  }, [invoiceId, currentAddress, onPermissionDenied, sendMessage]);

  useEffect(() => {
    mountedRef.current = true;
    connect();

    const presenceInterval = setInterval(() => {
      if (currentAddress && isConnectedRef.current) {
        sendMessage({ type: "presence", address: currentAddress, online: true });
      }
    }, 15_000);

    const cursorCleanup = setInterval(() => {
      const now = Date.now();
      setRemoteCursors((prev) => prev.filter((c) => now - c.timestamp < CURSOR_TTL_MS));
      setRemotePresence((prev) => prev.filter((p) => p.online)); // keep online presence
    }, 2_000);

    return () => {
      mountedRef.current = false;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      clearInterval(presenceInterval);
      clearInterval(cursorCleanup);

      const socket = socketRef.current;
      socketRef.current = null;
      if (socket) {
        if (currentAddress && socket.readyState === WebSocket.OPEN) {
          try {
            socket.send(
              JSON.stringify({ type: "presence", address: currentAddress, online: false })
            );
          } catch {}
        }
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close();
      }
    };
  }, [invoiceId, currentAddress, connect, sendMessage]);

  return {
    remoteCursors,
    remotePresence,
    isConnected,
    connectionError,
    focusedField,
    setFocusedField,
    emitFieldBlur,
  };
}
