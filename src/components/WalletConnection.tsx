import React, { useCallback, useEffect, useMemo, useState } from 'react';

export interface WalletProvider {
  id: string;
  name: string;
  icon?: string;
  url?: string;
  detect: () => boolean;
  connect: () => Promise<{ address: string; chainId?: string }>;
  disconnect?: () => Promise<void>;
}

export type WalletStatus = 'idle' | 'detecting' | 'connecting' | 'connected' | 'error';

export interface WalletConnectionProps {
  providers?: WalletProvider[];
  onConnected?: (wallet: WalletProvider, address: string) => void;
  onDisconnected?: () => void;
  onError?: (error: Error) => void;
  className?: string;
}

const defaultProviders: WalletProvider[] = [
  {
    id: 'freighter',
    name: 'Freighter',
    url: 'https://freighter.app',
    detect: () =>
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { freighter?: unknown }).freighter),
    connect: async () => {
      const freighter = (window as unknown as {
        freighter?: { getPublicKey?: () => Promise<string> };
      }).freighter;
      if (!freighter?.getPublicKey) {
        throw new Error('Freighter wallet is not available');
      }
      const address = await freighter.getPublicKey();
      return { address };
    },
  },
  {
    id: 'albedo',
    name: 'Albedo',
    url: 'https://albedo.link',
    detect: () =>
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { albedo?: unknown }).albedo),
    connect: async () => {
      const albedo = (window as unknown as {
        albedo?: { publicKey?: (opts?: unknown) => Promise<{ pubkey: string }> };
      }).albedo;
      if (!albedo?.publicKey) {
        throw new Error('Albedo wallet is not available');
      }
      const result = await albedo.publicKey({});
      return { address: result.pubkey };
    },
  },
  {
    id: 'xbull',
    name: 'xBull',
    url: 'https://xbull.app',
    detect: () =>
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { xbull?: unknown }).xbull),
    connect: async () => {
      const xbull = (window as unknown as {
        xbull?: { getPublicKey?: () => Promise<string> };
      }).xbull;
      if (!xbull?.getPublicKey) {
        throw new Error('xBull wallet is not available');
      }
      const address = await xbull.getPublicKey();
      return { address };
    },
  },
];

function shortenAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export const WalletConnection: React.FC<WalletConnectionProps> = ({
  providers = defaultProviders,
  onConnected,
  onDisconnected,
  onError,
  className,
}) => {
  const [status, setStatus] = useState<WalletStatus>('detecting');
  const [available, setAvailable] = useState<WalletProvider[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [connectedWallet, setConnectedWallet] = useState<WalletProvider | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatus('detecting');
    const detected = providers.filter((provider) => {
      try {
        return provider.detect();
      } catch {
        return false;
      }
    });
    setAvailable(detected);
    setSelectedId((current) =>
      current && detected.some((p) => p.id === current)
        ? current
        : detected[0]?.id ?? null,
    );
    setStatus('idle');
  }, [providers]);

  const selectedProvider = useMemo(
    () => available.find((p) => p.id === selectedId) ?? null,
    [available, selectedId],
  );

  const handleConnect = useCallback(async () => {
    if (!selectedProvider) return;
    setStatus('connecting');
    setError(null);
    try {
      const result = await selectedProvider.connect();
      if (!result?.address) {
        throw new Error('Wallet did not return an address');
      }
      setAddress(result.address);
      setConnectedWallet(selectedProvider);
      setStatus('connected');
      onConnected?.(selectedProvider, result.address);
    } catch (err) {
      const errorObj = err instanceof Error ? err : new Error(String(err));
      setError(errorObj.message);
      setStatus('error');
      onError?.(errorObj);
    }
  }, [selectedProvider, onConnected, onError]);

  const handleDisconnect = useCallback(async () => {
    try {
      await connectedWallet?.disconnect?.();
    } catch {
      // ignore disconnect errors
    }
    setConnectedWallet(null);
    setAddress(null);
    setError(null);
    setStatus('idle');
    onDisconnected?.();
  }, [connectedWallet, onDisconnected]);

  return (
    <div className={className} data-testid="wallet-connection">
      <div data-testid="wallet-status" data-status={status}>
        {status === 'detecting' && 'Detecting wallets...'}
        {status === 'idle' && 'Select a wallet to connect'}
        {status === 'connecting' && 'Connecting...'}
        {status === 'connected' && address && (
          <span>
            Connected: {connectedWallet?.name} ({shortenAddress(address)})
          </span>
        )}
        {status === 'error' && <span role="alert">{error ?? 'Connection failed'}</span>}
      </div>

      {status !== 'connected' && (
        <div data-testid="wallet-list">
          {available.length === 0 && status !== 'detecting' ? (
            <p data-testid="wallet-empty">No wallets detected.</p>
          ) : (
            available.map((provider) => (
              <button
                key={provider.id}
                type="button"
                data-testid={`wallet-option-${provider.id}`}
                aria-pressed={selectedId === provider.id}
                disabled={status === 'connecting'}
                onClick={() => setSelectedId(provider.id)}
              >
                {provider.name}
              </button>
            ))
          )}
        </div>
      )}

      {status !== 'connected' ? (
        <button
          type="button"
          data-testid="wallet-connect-button"
          disabled={!selectedProvider || status === 'connecting' || status === 'detecting'}
          onClick={handleConnect}
        >
          {status === 'connecting' ? 'Connecting...' : 'Connect Wallet'}
        </button>
      ) : (
        <button
          type="button"
          data-testid="wallet-disconnect-button"
          onClick={handleDisconnect}
        >
          Disconnect
        </button>
      )}
    </div>
  );
};

export default WalletConnection;
