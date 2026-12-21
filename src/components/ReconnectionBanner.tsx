'use client';

import { useEffect, useState } from 'react';

export interface ReconnectionBannerProps {
  show?: boolean;
  isConnected?: boolean;
  attempt?: number;
  reconnectDelayMs?: number;
  reconnectedDurationMs?: number;
}

export function ReconnectionBanner({
  show,
  isConnected,
  attempt,
  reconnectDelayMs,
  reconnectedDurationMs = 3000,
}: ReconnectionBannerProps) {
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    if (!show || !isConnected) {
      setShowReconnected(false);
      return;
    }

    setShowReconnected(true);
    const timer = setTimeout(() => {
      setShowReconnected(false);
    }, reconnectedDurationMs);

    return () => clearTimeout(timer);
  }, [show, isConnected, reconnectedDurationMs]);

  if (!show) return null;

  if (isConnected) {
    if (!showReconnected) return null;

    return (
      <div
        role="status"
        aria-live="polite"
        className="mb-4 p-3 bg-green-950 border border-green-700 text-green-300 rounded-lg text-sm"
      >
        ✓ Reconnected
      </div>
    );
  }

  const attemptInfo =
    typeof attempt === 'number' && attempt > 0
      ? ` (attempt ${attempt}${typeof reconnectDelayMs === 'number' ? `, retrying in ${Math.round(reconnectDelayMs / 1000)}s` : ''})`
      : '';

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 p-3 bg-yellow-950 border border-yellow-700 text-yellow-300 rounded-lg text-sm"
    >
      ⚠ Reconnecting...{attemptInfo}
    </div>
  );
}

export default ReconnectionBanner;