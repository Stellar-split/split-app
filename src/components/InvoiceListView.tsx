import React, { useCallback, useMemo, useRef, useState } from 'react';
import { InvoiceListSentinel } from './InvoiceListSentinel';

export interface Invoice {
  id: string;
  recipient: string;
  amount: number;
  status: 'paid' | 'pending' | 'overdue' | 'draft';
  date: string;
}

export interface InvoiceListViewProps {
  invoices: Invoice[];
  pageSize?: number;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  allLoaded?: boolean;
}

type SortKey = 'id' | 'recipient' | 'amount' | 'status' | 'date';
type SortDirection = 'asc' | 'desc';

const STATUS_OPTIONS: Array<Invoice['status'] | 'all'> = [
  'all',
  'paid',
  'pending',
  'overdue',
  'draft',
];

export const InvoiceListView: React.FC<InvoiceListViewProps> = ({
  invoices,
  pageSize = 10,
  onLoadMore,
  hasMore,
  loadingMore = false,
  allLoaded = false,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Invoice['status'] | 'all'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  const isInfiniteScroll = typeof onLoadMore === 'function';
  const loadMoreInFlightRef = useRef(false);

  const handleLoadMore = useCallback(() => {
    if (!onLoadMore) return;
    if (hasMore === false) return;
    if (loadingMore) return;
    if (loadMoreInFlightRef.current) return;
    loadMoreInFlightRef.current = true;
    try {
      onLoadMore();
    } finally {
      // Release the guard on the next tick so repeated intersection
      // callbacks within the same render cycle cannot double-fetch.
      Promise.resolve().then(() => {
        loadMoreInFlightRef.current = false;
      });
    }
  }, [onLoadMore, hasMore, loadingMore]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return invoices.filter((invoice) => {
      if (statusFilter !== 'all' && invoice.status !== statusFilter) {
        return false;
      }
      if (dateFrom && invoice.date < dateFrom) {
        return false;
      }
      if (dateTo && invoice.date > dateTo) {
        return false;
      }
      if (query) {
        const haystack = `${invoice.id} ${invoice.recipient}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [invoices, search, statusFilter, dateFrom, dateTo]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      let comparison = 0;
      if (sortKey === 'amount') {
        comparison = a.amount - b.amount;
      } else {
        comparison = String(a[sortKey]).localeCompare(String(b[sortKey]));
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
    return copy;
  }, [filtered, sortKey, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const pageItems = isInfiniteScroll
    ? sorted
    : sorted.slice(startIndex, startIndex + pageSize);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
    setPage(1);
  };

  const sortIndicator = (key: SortKey) => {
    if (sortKey !== key) return '';
    return sortDirection === 'asc' ? ' \u2191' : ' \u2193';
  };

  return (
    <div className="invoice-list-view">
      <div className="invoice-list-filters">
        <input
          type="search"
          placeholder="Search by ID or recipient"
          aria-label="Search invoices"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as Invoice['status'] | 'all');
            setPage(1);
          }}
        >
          {STATUS_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {status === 'all' ? 'All statuses' : status}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="From date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
        />
        <input
          type="date"
          aria-label="To date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <table className="invoice-list-table">
        <thead>
          <tr>
            <th>
              <button type="button" onClick={() => handleSort('id')}>
                ID{sortIndicator('id')}
              </button>
            </th>
            <th>
              <button type="button" onClick={() => handleSort('recipient')}>
                Recipient{sortIndicator('recipient')}
              </button>
            </th>
            <th>
              <button type="button" onClick={() => handleSort('amount')}>
                Amount{sortIndicator('amount')}
              </button>
            </th>
            <th>
              <button type="button" onClick={() => handleSort('status')}>
                Status{sortIndicator('status')}
              </button>
            </th>
            <th>
              <button type="button" onClick={() => handleSort('date')}>
                Date{sortIndicator('date')}
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {pageItems.length === 0 ? (
            <tr>
              <td colSpan={5}>No invoices found</td>
            </tr>
          ) : (
            pageItems.map((invoice) => (
              <tr key={invoice.id}>
                <td>{invoice.id}</td>
                <td>{invoice.recipient}</td>
                <td>{invoice.amount.toFixed(2)}</td>
                <td>{invoice.status}</td>
                <td>{invoice.date}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {isInfiniteScroll ? (
        <InvoiceListSentinel
          onLoadMore={handleLoadMore}
          hasMore={hasMore !== false}
          loading={loadingMore}
          allLoaded={allLoaded}
        />
      ) : (
        <div className="invoice-list-pagination">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span>
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

export default InvoiceListView;
