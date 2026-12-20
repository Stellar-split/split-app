"use client";

import { useOnlineStatus } from "@/lib/pwa";

/**
 * OfflineIndicator — a polite banner shown while the device is offline, so
 * users know they are seeing cached data and that payments will not go out
 * until the connection is back.
 */
export default function OfflineIndicator() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" aria-live="polite" className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-black">
      You are offline. Showing saved data; payments will send once you reconnect.
    </div>
  );
}
