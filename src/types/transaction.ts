export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'cancelled';

export type TransactionType = 'send' | 'receive' | 'swap' | 'payment';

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
