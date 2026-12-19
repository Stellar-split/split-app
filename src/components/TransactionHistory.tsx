import React, { useMemo, useState } from 'react';

export interface Transaction {
  id: string;
  type: 'send' | 'receive' | 'swap' | 'payment';
  amount: number;
  asset: string;
  status: 'pending' | 'confirmed' | 'failed';
  timestamp: string | number | Date;
  counterparty?: string;
  fee?: number;
  hash?: string;
  note?: string;
}

export type TransactionTypeFilter = 'all' | Transaction['type'];
export type TransactionStatusFilter = 'all' | Transaction['status'];
export type TransactionSortKey = 'timestamp' | 'amount';
export type SortDirection = 'asc' | 'desc';

export interface TransactionHistoryProps {
  transactions: Transaction[];
  onSelect?: (transaction: Transaction) => void;
  initialTypeFilter?: TransactionTypeFilter;
  initialStatusFilter?: TransactionStatusFilter;
  initialSortKey?: TransactionSortKey;
  initialSortDirection?: SortDirection;
}

const TYPE_OPTIONS: TransactionTypeFilter[] = ['all', 'send', 'receive', 'swap', 'payment'];
const STATUS_OPTIONS: TransactionStatusFilter[] = ['all', 'pending', 'confirmed', 'failed'];

function toTimestamp(value: Transaction['timestamp']): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatTimestamp(value: Transaction['timestamp']): string {
  const date = value instanceof Date ? value : new Date(toTimestamp(value));
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

function formatAmount(amount: number, asset: string): string {
  return `${amount} ${asset}`;
}

export const TransactionHistory: React.FC<TransactionHistoryProps> = ({
  transactions,
  onSelect,
  initialTypeFilter = 'all',
  initialStatusFilter = 'all',
  initialSortKey = 'timestamp',
  initialSortDirection = 'desc',
}) => {
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>(initialTypeFilter);
  const [statusFilter, setStatusFilter] = useState<TransactionStatusFilter>(initialStatusFilter);
  const [sortKey, setSortKey] = useState<TransactionSortKey>(initialSortKey);
  const [sortDirection, setSortDirection] = useState<SortDirection>(initialSortDirection);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visibleTransactions = useMemo(() => {
    const filtered = transactions.filter((tx) => {
      const matchesType = typeFilter === 'all' || tx.type === typeFilter;
      const matchesStatus = statusFilter === 'all' || tx.status === statusFilter;
      return matchesType && matchesStatus;
    });

    const direction = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'amount') {
        return (a.amount - b.amount) * direction;
      }
      return (toTimestamp(a.timestamp) - toTimestamp(b.timestamp)) * direction;
    });
  }, [transactions, typeFilter, statusFilter, sortKey, sortDirection]);

  const selectedTransaction = useMemo(
    () => transactions.find((tx) => tx.id === selectedId) ?? null,
    [transactions, selectedId],
  );

  const handleSelect = (transaction: Transaction) => {
    setSelectedId(transaction.id);
    onSelect?.(transaction);
  };

  const toggleSortDirection = () => {
    setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
  };

  return (
    <section className="transaction-history" aria-label="Transaction history">
      <header className="transaction-history__header">
        <h2>Transaction History</h2>
        <div className="transaction-history__filters">
          <label>
            Type
            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TransactionTypeFilter)}
            >
              {TYPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === 'all' ? 'All types' : option}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as TransactionStatusFilter)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === 'all' ? 'All statuses' : option}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select
              aria-label="Sort by"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as TransactionSortKey)}
            >
              <option value="timestamp">Date</option>
              <option value="amount">Amount</option>
            </select>
          </label>
          <button type="button" onClick={toggleSortDirection} aria-label="Toggle sort direction">
            {sortDirection === 'asc' ? 'Ascending' : 'Descending'}
          </button>
        </div>
      </header>

      {visibleTransactions.length === 0 ? (
        <p className="transaction-history__empty">No transactions found.</p>
      ) : (
        <table className="transaction-history__table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Date</th>
              <th>Counterparty</th>
            </tr>
          </thead>
          <tbody>
            {visibleTransactions.map((tx) => (
              <tr
                key={tx.id}
                className={tx.id === selectedId ? 'transaction-history__row--selected' : undefined}
                onClick={() => handleSelect(tx)}
                style={{ cursor: 'pointer' }}
              >
                <td>{tx.type}</td>
                <td>{formatAmount(tx.amount, tx.asset)}</td>
                <td>{tx.status}</td>
                <td>{formatTimestamp(tx.timestamp)}</td>
                <td>{tx.counterparty ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selectedTransaction && (
        <aside className="transaction-history__detail" aria-label="Transaction details">
          <h3>Transaction Details</h3>
          <dl>
            <dt>ID</dt>
            <dd>{selectedTransaction.id}</dd>
            <dt>Type</dt>
            <dd>{selectedTransaction.type}</dd>
            <dt>Amount</dt>
            <dd>{formatAmount(selectedTransaction.amount, selectedTransaction.asset)}</dd>
            <dt>Status</dt>
            <dd>{selectedTransaction.status}</dd>
            <dt>Date</dt>
            <dd>{formatTimestamp(selectedTransaction.timestamp)}</dd>
            {selectedTransaction.counterparty && (
              <>
                <dt>Counterparty</dt>
                <dd>{selectedTransaction.counterparty}</dd>
              </>
            )}
            {selectedTransaction.fee !== undefined && (
              <>
                <dt>Fee</dt>
                <dd>{formatAmount(selectedTransaction.fee, selectedTransaction.asset)}</dd>
              </>
            )}
            {selectedTransaction.hash && (
              <>
                <dt>Hash</dt>
                <dd>{selectedTransaction.hash}</dd>
              </>
            )}
            {selectedTransaction.note && (
              <>
                <dt>Note</dt>
                <dd>{selectedTransaction.note}</dd>
              </>
            )}
          </dl>
          <button type="button" onClick={() => setSelectedId(null)}>
            Close
          </button>
        </aside>
      )}
    </section>
  );
};

export default TransactionHistory;
