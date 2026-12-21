'use client';

export interface PresencePillProps {
  presences?: Array<{ address: string; name?: string }>;
  currentAddress?: string;
  connected?: boolean;
}

export function PresencePill({ presences = [], currentAddress, connected = true }: PresencePillProps) {
  const others = currentAddress
    ? presences.filter((p) => p.address !== currentAddress)
    : presences;
  const count = others.length;

  if (!connected) {
    return (
      <div
        className="flex items-center gap-2 px-3 py-1 bg-gray-800 rounded-full text-xs"
        data-testid="presence-pill"
        data-connected="false"
      >
        <span className="w-2 h-2 bg-gray-500 rounded-full" data-testid="presence-status-dot"></span>
        <span className="text-gray-400">Offline</span>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-2 px-3 py-1 bg-gray-800 rounded-full text-xs"
      data-testid="presence-pill"
      data-connected="true"
    >
      <span className="w-2 h-2 bg-green-500 rounded-full" data-testid="presence-status-dot"></span>
      <span className="text-gray-300">
        {count} {count === 1 ? 'editing' : 'editing'}
      </span>
    </div>
  );
}

export default PresencePill;