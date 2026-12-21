/**
 * Blockchain client module (issue #1334)
 *
 * Abstracts network configuration, smart contract invocation, transaction
 * building/submission and status polling, with error handling and retry support.
 */

export type NetworkName = 'mainnet' | 'testnet' | 'localhost';

export interface NetworkConfig {
  name: NetworkName;
  chainId: number;
  rpcUrl: string;
  explorerUrl?: string;
  confirmations: number;
  timeoutMs: number;
}

export interface ContractCall {
  address: string;
  abi: unknown[];
  method: string;
  args?: unknown[];
  from?: string;
  value?: bigint;
}

export interface ContractCallResult<T = unknown> {
  success: boolean;
  result?: T;
  error?: string;
  txHash?: string;
}

export interface TransactionRequest {
  from: string;
  to: string;
  value?: bigint;
  data?: string;
  gasLimit?: bigint;
  gasPrice?: bigint;
  nonce?: number;
}

export interface TransactionReceipt {
  txHash: string;
  status: 'pending' | 'confirmed' | 'failed';
  blockNumber?: number;
  confirmations: number;
  gasUsed?: bigint;
  error?: string;
}

export interface WalletProvider {
  getAddress(): Promise<string>;
  signTransaction(tx: TransactionRequest): Promise<string>;
  isConnected(): Promise<boolean>;
}

export interface BlockchainClientOptions {
  network?: NetworkName;
  rpcUrl?: string;
  wallet?: WalletProvider;
  maxRetries?: number;
  retryDelayMs?: number;
  fetchImpl?: typeof fetch;
}

export class BlockchainError extends Error {
  readonly code: string;
  readonly cause?: unknown;

  constructor(message: string, code = 'BLOCKCHAIN_ERROR', cause?: unknown) {
    super(message);
    this.name = 'BlockchainError';
    this.code = code;
    this.cause = cause;
  }
}

export const NETWORKS: Record<NetworkName, NetworkConfig> = {
  mainnet: {
    name: 'mainnet',
    chainId: 1,
    rpcUrl: 'https://mainnet.example-rpc.invalid',
    explorerUrl: 'https://explorer.example.invalid',
    confirmations: 3,
    timeoutMs: 30_000,
  },
  testnet: {
    name: 'testnet',
    chainId: 11155111,
    rpcUrl: 'https://testnet.example-rpc.invalid',
    explorerUrl: 'https://testnet-explorer.example.invalid',
    confirmations: 1,
    timeoutMs: 30_000,
  },
  localhost: {
    name: 'localhost',
    chainId: 31337,
    rpcUrl: 'http://127.0.0.1:8545',
    confirmations: 1,
    timeoutMs: 10_000,
  },
};

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAY_MS = 250;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(error: unknown): boolean {
  if (error instanceof BlockchainError) {
    return error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT';
  }
  return true;
}

export class BlockchainClient {
  readonly config: NetworkConfig;
  private readonly wallet?: WalletProvider;
  private readonly maxRetries: number;
  private readonly retryDelayMs: number;
  private readonly fetchImpl: typeof fetch;
  private requestId = 0;

  constructor(options: BlockchainClientOptions = {}) {
    const network = options.network ?? 'testnet';
    const base = NETWORKS[network];
    if (!base) {
      throw new BlockchainError(`Unknown network: ${String(network)}`, 'INVALID_NETWORK');
    }
    this.config = {
      ...base,
      rpcUrl: options.rpcUrl ?? base.rpcUrl,
    };
    this.wallet = options.wallet;
    this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    this.retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  /** Returns the configured network information. */
  getNetwork(): NetworkConfig {
    return { ...this.config };
  }

  /** Returns the connected wallet address, if a wallet is configured. */
  async getWalletAddress(): Promise<string> {
    if (!this.wallet) {
      throw new BlockchainError('No wallet provider configured', 'NO_WALLET');
    }
    const connected = await this.wallet.isConnected();
    if (!connected) {
      throw new BlockchainError('Wallet is not connected', 'WALLET_NOT_CONNECTED');
    }
    return this.wallet.getAddress();
  }

  /** Low-level JSON-RPC request with retry support. */
  async rpc<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
    const payload = {
      jsonrpc: '2.0',
      id: ++this.requestId,
      method,
      params,
    };

    return this.withRetry(async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
      try {
        const response = await this.fetchImpl(this.config.rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new BlockchainError(
            `RPC request failed with status ${response.status}`,
            'NETWORK_ERROR',
          );
        }

        const json = (await response.json()) as {
          result?: T;
          error?: { message?: string; code?: number };
        };

        if (json.error) {
          throw new BlockchainError(
            json.error.message ?? 'RPC error',
            'RPC_ERROR',
            json.error,
          );
        }

        return json.result as T;
      } catch (error) {
        if (error instanceof BlockchainError) {
          throw error;
        }
        if (error instanceof Error && error.name === 'AbortError') {
          throw new BlockchainError('RPC request timed out', 'TIMEOUT', error);
        }
        throw new BlockchainError(
          error instanceof Error ? error.message : 'Unknown RPC error',
          'NETWORK_ERROR',
          error,
        );
      } finally {
        clearTimeout(timer);
      }
    });
  }

  /** Invokes a smart contract method (read or write). */
  async callContract<T = unknown>(call: ContractCall): Promise<ContractCallResult<T>> {
    if (!call.address) {
      throw new BlockchainError('Contract address is required', 'INVALID_CONTRACT');
    }
    if (!call.method) {
      throw new BlockchainError('Contract method is required', 'INVALID_METHOD');
    }

    try {
      const data = this.encodeCall(call);
      const from = call.from ?? (this.wallet ? await this.getWalletAddress() : undefined);

      if (call.value !== undefined && call.value > 0n) {
        const tx = await this.sendTransaction({
          from: from ?? '0x0000000000000000000000000000000000000000',
          to: call.address,
          value: call.value,
          data,
        });
        return { success: true, txHash: tx.txHash };
      }

      const result = await this.rpc<T>('eth_call', [
        {
          to: call.address,
          from,
          data,
        },
        'latest',
      ]);

      return { success: true, result };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Contract call failed',
      };
    }
  }

  /** Builds a transaction request, filling in defaults where possible. */
  async buildTransaction(request: TransactionRequest): Promise<TransactionRequest> {
    if (!request.to) {
      throw new BlockchainError('Transaction recipient is required', 'INVALID_TX');
    }

    const from = request.from || (this.wallet ? await this.getWalletAddress() : '');
    if (!from) {
      throw new BlockchainError('Transaction sender is required', 'INVALID_TX');
    }

    let nonce = request.nonce;
    if (nonce === undefined) {
      try {
        const nonceHex = await this.rpc<string>('eth_getTransactionCount', [from, 'pending']);
        nonce = parseInt(nonceHex, 16);
      } catch {
        nonce = undefined;
      }
    }

    let gasPrice = request.gasPrice;
    if (gasPrice === undefined) {
      try {
        const priceHex = await this.rpc<string>('eth_gasPrice', []);
        gasPrice = BigInt(priceHex);
      } catch {
        gasPrice = undefined;
      }
    }

    return {
      ...request,
      from,
      value: request.value ?? 0n,
      nonce,
      gasPrice,
    };
  }

  /** Signs and submits a transaction, returning its hash. */
  async sendTransaction(request: TransactionRequest): Promise<{ txHash: string }> {
    const tx = await this.buildTransaction(request);

    if (!this.wallet) {
      throw new BlockchainError('No wallet provider configured', 'NO_WALLET');
    }

    const signed = await this.wallet.signTransaction(tx);

    const txHash = await this.withRetry(() =>
      this.rpc<string>('eth_sendRawTransaction', [signed]),
    );

    if (!txHash) {
      throw new BlockchainError('Transaction submission returned no hash', 'TX_FAILED');
    }

    return { txHash };
  }

  /** Polls for a transaction receipt until confirmed, failed, or timed out. */
  async waitForTransaction(
    txHash: string,
    options: { confirmations?: number; timeoutMs?: number; pollIntervalMs?: number } = {},
  ): Promise<TransactionReceipt> {
    const requiredConfirmations = options.confirmations ?? this.config.confirmations;
    const timeoutMs = options.timeoutMs ?? this.config.timeoutMs * 4;
    const pollIntervalMs = options.pollIntervalMs ?? 500;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const receipt = await this.getTransactionReceipt(txHash);
      if (receipt && receipt.status !== 'pending') {
        if (receipt.status === 'failed') {
          return receipt;
        }
        if (receipt.confirmations >= requiredConfirmations) {
          return receipt;
        }
      }
      await sleep(pollIntervalMs);
    }

    throw new BlockchainError(
      `Transaction ${txHash} was not confirmed within ${timeoutMs}ms`,
      'TIMEOUT',
    );
  }

  /** Fetches the current receipt/status for a transaction. */
  async getTransactionReceipt(txHash: string): Promise<TransactionReceipt | null> {
    const receipt = await this.rpc<{
      status?: string;
      blockNumber?: string;
      gasUsed?: string;
    } | null>('eth_getTransactionReceipt', [txHash]);

    if (!receipt) {
      return {
        txHash,
        status: 'pending',
        confirmations: 0,
      };
    }

    const status = receipt.status === '0x1' ? 'confirmed' : 'failed';
    const blockNumber = receipt.blockNumber ? parseInt(receipt.blockNumber, 16) : undefined;

    let confirmations = 0;
    if (blockNumber !== undefined) {
      try {
        const latestHex = await this.rpc<string>('eth_blockNumber', []);
        const latest = parseInt(latestHex, 16);
        confirmations = Math.max(0, latest - blockNumber + 1);
      } catch {
        confirmations = status === 'confirmed' ? 1 : 0;
      }
    }

    return {
      txHash,
      status,
      blockNumber,
      confirmations,
      gasUsed: receipt.gasUsed ? BigInt(receipt.gasUsed) : undefined,
    };
  }

  /** Encodes a contract call into calldata (minimal selector + args encoding). */
  private encodeCall(call: ContractCall): string {
    const selector = this.functionSelector(call.method);
    const encodedArgs = (call.args ?? [])
      .map((arg) => this.encodeArg(arg))
      .join('');
    return `0x${selector}${encodedArgs}`;
  }

  /** Computes a deterministic 4-byte function selector from the method signature. */
  private functionSelector(method: string): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < method.length; i++) {
      hash ^= method.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
  }

  /** Encodes a single argument into a 32-byte hex word. */
  private encodeArg(arg: unknown): string {
    if (typeof arg === 'bigint' || typeof arg === 'number') {
      const value = BigInt(arg);
      return value.toString(16).padStart(64, '0');
    }
    if (typeof arg === 'boolean') {
      return (arg ? 1 : 0).toString(16).padStart(64, '0');
    }
    if (typeof arg === 'string') {
      if (arg.startsWith('0x')) {
        return arg.slice(2).padStart(64, '0');
      }
      let hex = '';
      for (let i = 0; i < arg.length; i++) {
        hex += arg.charCodeAt(i).toString(16).padStart(2, '0');
      }
      return hex.padEnd(64, '0');
    }
    return '0'.repeat(64);
  }

  /** Executes an async operation with exponential backoff retries. */
  private async withRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        if (attempt === this.maxRetries || !isRetryableError(error)) {
          break;
        }
        await sleep(this.retryDelayMs * Math.pow(2, attempt));
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new BlockchainError('Operation failed after retries', 'RETRY_EXHAUSTED', lastError);
  }
}

export function createBlockchainClient(options?: BlockchainClientOptions): BlockchainClient {
  return new BlockchainClient(options);
}

export default BlockchainClient;