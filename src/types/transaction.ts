export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'cancelled';

export type TransactionType = 'send' | 'receive' | 'swap' | 'payment';

export type BlockchainTransactionStatus =
  | 'pending'
  | 'submitted'
  | 'confirmed'
  | 'failed'
  | 'cancelled';

export interface Transaction {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: number;
  asset: string;
  fee?: number;
  from?: string;
  to?: string;
  timestamp: string;
  memo?: string;
  hash?: string;
  ledger?: number;
  error?: string;
  retryCount?: number;
  lastRetryAt?: string;
  blockchainStatus?: BlockchainTransactionStatus;
}

export interface ContractCall {
  contractId: string;
  method: string;
  args?: unknown[];
  hash?: string;
  ledger?: number;
  status?: BlockchainTransactionStatus;
  error?: string;
  retryCount?: number;
  lastRetryAt?: string;
}

export interface TransactionSubmission {
  hash: string;
  ledger?: number;
  status: BlockchainTransactionStatus;
  fee?: number;
  error?: string;
  retryCount?: number;
  lastRetryAt?: string;
}

export type TransactionSortField = 'timestamp' | 'amount' | 'status' | 'type';

export type SortDirection = 'asc' | 'desc';

export interface TransactionFilters {
  status?: TransactionStatus | 'all';
  type?: TransactionType | 'all';
  asset?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface TransactionSort {
  field: TransactionSortField;
  direction: SortDirection;
}

export interface TransactionHistoryState {
  transactions: Transaction[];
  filters: TransactionFilters;
  sort: TransactionSort;
  selectedTransactionId: string | null;
}