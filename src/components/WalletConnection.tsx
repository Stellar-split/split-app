import React, { useCallback, useEffect, useMemo, useState } from 'react';

export interface WalletProvider {
  id: string;
  name: string;
  icon?: string;
  url?: string;
  detect: () => boolean;
  connect: () => Promise<{ address: string; chainId?: string; network?: string }>;
  disconnect?: () => Promise<void>;
  signTransaction?: (xdr: string, opts?: { network?: string }) => Promise<string>;
  signMessage?: (message: string) => Promise<string>;
}

export type WalletStatus = 'idle' | 'detecting' | 'connecting' | 'connected' | 'error';

export interface ConnectedWalletAdapter {
  id: string;
  name: string;
  address: string;
  chainId?: string;
  network?: string;
  signTransaction: (xdr: string, opts?: { network?: string }) => Promise<string>;
  signMessage: (message: string) => Promise<string>;
  disconnect: () => Promise<void>;
}

export interface WalletConnectionProps {
  providers?: WalletProvider[];
  onConnected?: (wallet: WalletProvider, address: string, adapter?: ConnectedWalletAdapter) => void;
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
        freighter?: {
          getPublicKey?: () => Promise<string>;
          getNetwork?: () => Promise<string>;
          getNetworkDetails?: () => Promise<{ network?: string; networkPassphrase?: string }>;
        };
      }).freighter;
      if (!freighter?.getPublicKey) {
        throw new Error('Freighter wallet is not available');
      }
      const address = await freighter.getPublicKey();
      let network: string | undefined;
      try {
        if (freighter.getNetworkDetails) {
          const details = await freighter.getNetworkDetails();
          network = details?.network;
        } else if (freighter.getNetwork) {
          network = await freighter.getNetwork();
        }
      } catch {
        // network info is optional
      }
      return { address, network, chainId: network };
    },
    signTransaction: async (xdr: string, opts?: { network?: string }) => {
      const freighter = (window as unknown as {
        freighter?: {
          signTransaction?: (
            xdr: string,
            opts?: { network?: string },
          ) => Promise<string | { signedTxXdr?: string }>;
        };
      }).freighter;
      if (!freighter?.signTransaction) {
        throw new Error('Freighter wallet cannot sign transactions');
      }
      const result = await freighter.signTransaction(xdr, opts);
      if (typeof result === 'string') return result;
      if (result && typeof result.signedTxXdr === 'string') return result.signedTxXdr;
      throw new Error('Freighter wallet returned an invalid signed transaction');
    },
    signMessage: async (message: string) => {
      const freighter = (window as unknown as {
        freighter?: { signMessage?: (message: string) => Promise<string> };
      }).freighter;
      if (!freighter?.signMessage) {
        throw new Error('Freighter wallet cannot sign messages');
      }
      return freighter.signMessage(message);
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
        albedo?: {
          publicKey?: (opts?: unknown) => Promise<{ pubkey: string }>;
          getNetwork?: () => Promise<string>;
        };
      }).albedo;
      if (!albedo?.publicKey) {
        throw new Error('Albedo wallet is not available');
      }
      const result = await albedo.publicKey({});
      let network: string | undefined;
      try {
        if (albedo.getNetwork) {
          network = await albedo.getNetwork();
        }
      } catch {
        // network info is optional
      }
      return { address: result.pubkey, network, chainId: network };
    },
    signTransaction: async (xdr: string, opts?: { network?: string }) => {
      const albedo = (window as unknown as {
        albedo?: {
          tx?: (opts: { xdr: string; network?: string }) => Promise<{ signed_envelope_xdr?: string }>;
        };
      }).albedo;
      if (!albedo?.tx) {
        throw new Error('Albedo wallet cannot sign transactions');
      }
      const result = await albedo.tx({ xdr, network: opts?.network });
      if (!result?.signed_envelope_xdr) {
        throw new Error('Albedo wallet returned an invalid signed transaction');
      }
      return result.signed_envelope_xdr;
    },
    signMessage: async (message: string) => {
      const albedo = (window as unknown as {
        albedo?: { signMessage?: (opts: { message: string }) => Promise<{ signed_message?: string }> };
      }).albedo;
      if (!albedo?.signMessage) {
        throw new Error('Albedo wallet cannot sign messages');
      }
      const result = await albedo.signMessage({ message });
      if (!result?.signed_message) {
        throw new Error('Albedo wallet returned an invalid signed message');
      }
      return result.signed_message;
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
        xbull?: {
          getPublicKey?: () => Promise<string>;
          getNetwork?: () => Promise<string>;
        };
      }).xbull;
      if (!xbull?.getPublicKey) {
        throw new Error('xBull wallet is not available');
      }
      const address = await xbull.getPublicKey();
      let network: string | undefined;
      try {
        if (xbull.getNetwork) {
          network = await xbull.getNetwork();
        }
      } catch {
        // network info is optional
      }
      return { address, network, chainId: network };
    },
    signTransaction: async (xdr: string, opts?: { network?: string }) => {
      const xbull = (window as unknown as {
        xbull?: {
          signTransaction?: (
            xdr: string,
            opts?: { network?: string },
          ) => Promise<string | { signedTxXdr?: string }>;
        };
      }).xbull;
      if (!xbull?.signTransaction) {
        throw new Error('xBull wallet cannot sign transactions');
      }
      const result = await xbull.signTransaction(xdr, opts);
      if (typeof result === 'string') return result;
      if (result && typeof result.signedTxXdr === 'string') return result.signedTxXdr;
      throw new Error('xBull wallet returned an invalid signed transaction');
    },
    signMessage: async (message: string) => {
      const xbull = (window as unknown as {
        xbull?: { signMessage?: (message: string) => Promise<string> };
      }).xbull;
      if (!xbull?.signMessage) {
        throw new Error('xBull wallet cannot sign messages');
      }
      return xbull.signMessage(message);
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
  const [chainId, setChainId] = useState<string | null>(null);
  const [network, setNetwork] = useState<string | null>(null);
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

  const adapter = useMemo<ConnectedWalletAdapter | null>(() => {
    if (!connectedWallet || !address) return null;
    return {
      id: connectedWallet.id,
      name: connectedWallet.name,
      address,
      chainId: chainId ?? undefined,
      network: network ?? undefined,
      signTransaction: async (xdr: string, opts?: { network?: string }) => {
        if (!connectedWallet.signTransaction) {
          throw new Error(`${connectedWallet.name} cannot sign transactions`);
        }
        return connectedWallet.signTransaction(xdr, {
          network: opts?.network ?? network ?? undefined,
        });
      },
      signMessage: async (message: string) => {
        if (!connectedWallet.signMessage) {
          throw new Error(`${connectedWallet.name} cannot sign messages`);
        }
        return connectedWallet.signMessage(message);
      },
      disconnect: async () => {
        await connectedWallet.disconnect?.();
      },
    };
  }, [connectedWallet, address, chainId, network]);

  const handleConnect = useCallback(async () => {
    if (!selectedProvider) return;
    setStatus('connecting');
    setError(null);
    try {
      const result = await selectedProvider.connect();
      if (!result?.address) {
        throw new Error('Wallet did not return an address');
      }
      const resolvedNetwork = result.network ?? result.chainId ?? null;
      const resolvedChainId = result.chainId ?? result.network ?? null;
      setAddress(result.address);
      setNetwork(resolvedNetwork);
      setChainId(resolvedChainId);
      setConnectedWallet(selectedProvider);
      setStatus('connected');
      const connectedAdapter: ConnectedWalletAdapter = {
        id: selectedProvider.id,
        name: selectedProvider.name,
        address: result.address,
        chainId: resolvedChainId ?? undefined,
        network: resolvedNetwork ?? undefined,
        signTransaction: async (xdr: string, opts?: { network?: string }) => {
          if (!selectedProvider.signTransaction) {
            throw new Error(`${selectedProvider.name} cannot sign transactions`);
          }
          return selectedProvider.signTransaction(xdr, {
            network: opts?.network ?? resolvedNetwork ?? undefined,
          });
        },
        signMessage: async (message: string) => {
          if (!selectedProvider.signMessage) {
            throw new Error(`${selectedProvider.name} cannot sign messages`);
          }
          return selectedProvider.signMessage(message);
        },
        disconnect: async () => {
          await selectedProvider.disconnect?.();
        },
      };
      onConnected?.(selectedProvider, result.address, connectedAdapter);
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
    setChainId(null);
    setNetwork(null);
    setError(null);
    setStatus('idle');
    onDisconnected?.();
  }, [connectedWallet, onDisconnected]);

  return (
    <div
      className={className}
      data-testid="wallet-connection"
      data-adapter-ready={adapter ? 'true' : 'false'}
    >
      <div data-testid="wallet-status" data-status={status}>
        {status === 'detecting' && 'Detecting wallets...'}
        {status === 'idle' && 'Select a wallet to connect'}
        {status === 'connecting' && 'Connecting...'}
        {status === 'connected' && address && (
          <span>
            Connected: {connectedWallet?.name} ({shortenAddress(address)})
            {network ? ` on ${network}` : ''}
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