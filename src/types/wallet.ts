export type WalletId = 'freighter' | 'albedo' | 'xbull' | 'rabet' | 'lobstr';

export type WalletStatus = 'idle' | 'detecting' | 'connecting' | 'connected' | 'disconnected' | 'error';

export type BlockchainNetwork = 'public' | 'testnet' | 'futurenet' | 'local';

export interface NetworkInfo {
  id: BlockchainNetwork;
  name: string;
  passphrase: string;
  horizonUrl: string;
  sorobanRpcUrl?: string;
  explorerUrl?: string;
}

export interface WalletCapabilities {
  canSign: boolean;
  canSignTransaction: boolean;
  canSignMessage: boolean;
  supportsSoroban: boolean;
}

export interface WalletMetadata {
  network?: BlockchainNetwork;
  chainId?: string;
  providerVersion?: string;
  userAgent?: string;
  [key: string]: unknown;
}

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
  chain?: BlockchainNetwork;
  capabilities?: WalletCapabilities;
  metadata?: WalletMetadata;
}

export interface WalletState {
  status: WalletStatus;
  wallets: WalletInfo[];
  connection: WalletConnection | null;
  error: string | null;
}

export interface SignTransactionRequest {
  xdr: string;
  network?: BlockchainNetwork;
  accountToSign?: string;
}

export interface SignTransactionResult {
  signedXdr: string;
  signerAddress: string;
  network?: BlockchainNetwork;
}

export interface SignMessageRequest {
  message: string;
  accountToSign?: string;
}

export interface SignMessageResult {
  signature: string;
  signerAddress: string;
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
  getCapabilities?: () => WalletCapabilities | Promise<WalletCapabilities>;
  signTransaction?: (request: SignTransactionRequest) => Promise<SignTransactionResult>;
  signMessage?: (request: SignMessageRequest) => Promise<SignMessageResult>;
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

export const DEFAULT_NETWORKS: Record<BlockchainNetwork, NetworkInfo> = {
  public: {
    id: 'public',
    name: 'Stellar Public Network',
    passphrase: 'Public Global Stellar Network ; September 2015',
    horizonUrl: 'https://horizon.stellar.org',
    sorobanRpcUrl: 'https://soroban-rpc.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/public',
  },
  testnet: {
    id: 'testnet',
    name: 'Stellar Testnet',
    passphrase: 'Test SDF Network ; September 2015',
    horizonUrl: 'https://horizon-testnet.stellar.org',
    sorobanRpcUrl: 'https://soroban-testnet.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/testnet',
  },
  futurenet: {
    id: 'futurenet',
    name: 'Stellar Futurenet',
    passphrase: 'Test SDF Future Network ; October 2022',
    horizonUrl: 'https://horizon-futurenet.stellar.org',
    sorobanRpcUrl: 'https://rpc-futurenet.stellar.org',
    explorerUrl: 'https://stellar.expert/explorer/futurenet',
  },
  local: {
    id: 'local',
    name: 'Local Network',
    passphrase: 'Standalone Network ; February 2017',
    horizonUrl: 'http://localhost:8000',
    sorobanRpcUrl: 'http://localhost:8000/soroban/rpc',
  },
};

export const DEFAULT_WALLET_CAPABILITIES: WalletCapabilities = {
  canSign: true,
  canSignTransaction: true,
  canSignMessage: false,
  supportsSoroban: false,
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
