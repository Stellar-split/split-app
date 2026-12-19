export interface NetworkConfig {
  name: string;
  rpcUrl: string;
  chainId?: number;
  explorerUrl?: string;
}

export interface ContractConfig {
  address: string;
  name?: string;
}

const LOCALHOST_HOSTS = ['localhost', '127.0.0.1', '::1', '0.0.0.0'];

const ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;

function isLocalhostHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return LOCALHOST_HOSTS.includes(host) || host.endsWith('.localhost');
}

/**
 * Resolve a custom network definition into a normalized NetworkConfig.
 * Accepts either a full config object or a shorthand string (name or URL).
 */
export function resolveNetwork(
  network: string | NetworkConfig,
  customNetworks: Record<string, NetworkConfig> = {}
): NetworkConfig {
  if (typeof network === 'object' && network !== null) {
    return normalizeNetwork(network);
  }

  if (typeof network !== 'string' || network.trim() === '') {
    throw new Error('Network must be a non-empty string or network config object');
  }

  const key = network.trim();

  if (customNetworks[key]) {
    return normalizeNetwork(customNetworks[key]);
  }

  // Allow passing a raw RPC URL directly
  if (/^https?:\/\//i.test(key)) {
    return normalizeNetwork({ name: key, rpcUrl: key });
  }

  throw new Error(`Unknown network: ${key}`);
}

function normalizeNetwork(config: NetworkConfig): NetworkConfig {
  if (!config || typeof config !== 'object') {
    throw new Error('Invalid network configuration');
  }

  const name = typeof config.name === 'string' ? config.name.trim() : '';
  const rpcUrl = typeof config.rpcUrl === 'string' ? config.rpcUrl.trim() : '';

  if (!name) {
    throw new Error('Network name is required');
  }

  if (!rpcUrl) {
    throw new Error('Network rpcUrl is required');
  }

  validateNetworkFormat({ ...config, name, rpcUrl });

  return {
    ...config,
    name,
    rpcUrl,
  };
}

/**
 * Validate the format of a network configuration.
 * Returns true when valid, throws an Error otherwise.
 */
export function validateNetworkFormat(config: NetworkConfig): boolean {
  if (!config || typeof config !== 'object') {
    throw new Error('Invalid network configuration');
  }

  if (typeof config.name !== 'string' || config.name.trim() === '') {
    throw new Error('Network name must be a non-empty string');
  }

  if (typeof config.rpcUrl !== 'string' || config.rpcUrl.trim() === '') {
    throw new Error('Network rpcUrl must be a non-empty string');
  }

  let parsed: URL;
  try {
    parsed = new URL(config.rpcUrl);
  } catch {
    throw new Error(`Invalid rpcUrl: ${config.rpcUrl}`);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }

  if (config.chainId !== undefined) {
    if (typeof config.chainId !== 'number' || !Number.isInteger(config.chainId) || config.chainId <= 0) {
      throw new Error('chainId must be a positive integer');
    }
  }

  if (config.explorerUrl !== undefined) {
    if (typeof config.explorerUrl !== 'string' || config.explorerUrl.trim() === '') {
      throw new Error('explorerUrl must be a non-empty string');
    }
    try {
      const explorer = new URL(config.explorerUrl);
      if (explorer.protocol !== 'https:' && explorer.protocol !== 'http:') {
        throw new Error(`Unsupported explorer protocol: ${explorer.protocol}`);
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Unsupported explorer protocol')) {
        throw err;
      }
      throw new Error(`Invalid explorerUrl: ${config.explorerUrl}`);
    }
  }

  return true;
}

/**
 * Enforce HTTPS rules for a network URL.
 * Localhost URLs are allowed to use http.
 */
export function enforceHttps(url: string): boolean {
  if (typeof url !== 'string' || url.trim() === '') {
    throw new Error('URL must be a non-empty string');
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`Invalid URL: ${url}`);
  }

  if (parsed.protocol === 'https:') {
    return true;
  }

  if (parsed.protocol === 'http:' && isLocalhostHost(parsed.hostname)) {
    return true;
  }

  throw new Error(`HTTPS is required for non-localhost URLs: ${url}`);
}

/**
 * Determine whether a URL or hostname points to localhost.
 */
export function isLocalhost(urlOrHost: string): boolean {
  if (typeof urlOrHost !== 'string' || urlOrHost.trim() === '') {
    return false;
  }

  const value = urlOrHost.trim();

  if (isLocalhostHost(value)) {
    return true;
  }

  try {
    const parsed = new URL(value);
    return isLocalhostHost(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Validate a contract configuration or address.
 */
export function validateContract(contract: string | ContractConfig): boolean {
  if (typeof contract === 'string') {
    if (!ADDRESS_REGEX.test(contract.trim())) {
      throw new Error(`Invalid contract address: ${contract}`);
    }
    return true;
  }

  if (!contract || typeof contract !== 'object') {
    throw new Error('Invalid contract configuration');
  }

  if (typeof contract.address !== 'string' || !ADDRESS_REGEX.test(contract.address.trim())) {
    throw new Error(`Invalid contract address: ${contract.address}`);
  }

  if (contract.name !== undefined && (typeof contract.name !== 'string' || contract.name.trim() === '')) {
    throw new Error('Contract name must be a non-empty string');
  }

  return true;
}

/**
 * Validate a full network including its contracts.
 */
export function validateNetwork(
  config: NetworkConfig & { contracts?: Array<string | ContractConfig> }
): boolean {
  validateNetworkFormat(config);
  enforceHttps(config.rpcUrl);

  if (config.explorerUrl) {
    enforceHttps(config.explorerUrl);
  }

  if (config.contracts) {
    if (!Array.isArray(config.contracts)) {
      throw new Error('contracts must be an array');
    }
    config.contracts.forEach((contract) => validateContract(contract));
  }

  return true;
}
