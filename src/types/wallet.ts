export type WalletId = 'freighter' | 'albedo' | 'xbull' | 'rabet' | 'lobstr';

export type WalletStatus = 'idle' | 'detecting' | 'connecting' | 'connected' | 'disconnected' | 'error';

export interface WalletInfo {
  id: WalletId;
  name: string;
  description: string;
  icon?: string;
  url?: string;
  isAvailable: boolean;
}

export interface WalletConnection {
  walletId: WalletId;
  publicKey: string;
  network?: string;
  connectedAt: number;
}

export interface WalletState {
  status: WalletStatus;
  wallets: WalletInfo[];
  connection: WalletConnection | null;
  error: string | null;
}

export interface WalletAdapter {
  id: WalletId;
  name: string;
  description: string;
  icon?: string;
  url?: string;
  isAvailable: () => boolean | Promise<boolean>;
  connect: () => Promise<WalletConnection>;
  disconnect?: () => Promise<void>;
}

export interface WalletConnectionProps {
  onConnect?: (connection: WalletConnection) => void;
  onDisconnect?: () => void;
  onError?: (error: string) => void;
  className?: string;
}

export const WALLET_STATUS_LABELS: Record<WalletStatus, string> = {
  idle: 'Not connected',
  detecting: 'Detecting wallets...',
  connecting: 'Connecting...',
  connected: 'Connected',
  disconnected: 'Disconnected',
  error: 'Connection error',
};

export const DEFAULT_WALLETS: WalletInfo[] = [
  {
    id: 'freighter',
    name: 'Freighter',
    description: 'Browser extension wallet for Stellar',
    url: 'https://freighter.app',
    isAvailable: false,
  },
  {
    id: 'albedo',
    name: 'Albedo',
    description: 'Web-based Stellar wallet',
    url: 'https://albedo.link',
    isAvailable: false,
  },
  {
    id: 'xbull',
    name: 'xBull',
    description: 'Multi-platform Stellar wallet',
    url: 'https://xbull.app',
    isAvailable: false,
  },
  {
    id: 'rabet',
    name: 'Rabet',
    description: 'Browser extension wallet for Stellar',
    url: 'https://rabet.io',
    isAvailable: false,
  },
  {
    id: 'lobstr',
    name: 'LOBSTR',
    description: 'Stellar wallet for mobile and web',
    url: 'https://lobstr.co',
    isAvailable: false,
  },
];
