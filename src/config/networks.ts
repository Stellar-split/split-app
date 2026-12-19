export interface NetworkConfig {
  name: string;
  chainId: number;
  rpcUrl: string;
  explorerUrl?: string;
  contracts?: Record<string, string>;
}

const LOCALHOST_HOSTS = ['localhost', '127.0.0.1', '::1'];

const NETWORK_NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

export function isLocalhost(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return LOCALHOST_HOSTS.includes(hostname);
  } catch {
    return false;
  }
}

export function validateNetworkFormat(network: Partial<NetworkConfig>): boolean {
  if (!network || typeof network !== 'object') return false;
  if (typeof network.name !== 'string' || !NETWORK_NAME_PATTERN.test(network.name)) {
    return false;
  }
  if (typeof network.chainId !== 'number' || !Number.isInteger(network.chainId) || network.chainId <= 0) {
    return false;
  }
  if (typeof network.rpcUrl !== 'string' || !isValidUrl(network.rpcUrl)) {
    return false;
  }
  if (network.explorerUrl !== undefined && !isValidUrl(network.explorerUrl)) {
    return false;
  }
  return true;
}

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function enforceHttps(url: string): boolean {
  if (isLocalhost(url)) return true;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateContracts(contracts: Record<string, string> | undefined): boolean {
  if (contracts === undefined) return true;
  if (contracts === null || typeof contracts !== 'object') return false;
  return Object.values(contracts).every(
    (address) => typeof address === 'string' && ADDRESS_PATTERN.test(address),
  );
}

export function validateNetwork(network: Partial<NetworkConfig>): boolean {
  if (!validateNetworkFormat(network)) return false;
  if (!enforceHttps(network.rpcUrl as string)) return false;
  if (network.explorerUrl !== undefined && !enforceHttps(network.explorerUrl)) {
    return false;
  }
  if (!validateContracts(network.contracts)) return false;
  return true;
}

export function resolveNetwork(
  network: string | Partial<NetworkConfig>,
  customNetworks: NetworkConfig[] = [],
): NetworkConfig | undefined {
  if (typeof network === 'object' && network !== null) {
    return validateNetwork(network) ? (network as NetworkConfig) : undefined;
  }
  const key = String(network).toLowerCase();
  const match = customNetworks.find(
    (candidate) =>
      candidate.name.toLowerCase() === key || String(candidate.chainId) === key,
  );
  if (!match) return undefined;
  return validateNetwork(match) ? match : undefined;
}

export function resolveNetworks(
  networks: Array<string | Partial<NetworkConfig>>,
  customNetworks: NetworkConfig[] = [],
): NetworkConfig[] {
  return networks
    .map((network) => resolveNetwork(network, customNetworks))
    .filter((network): network is NetworkConfig => network !== undefined);
}
