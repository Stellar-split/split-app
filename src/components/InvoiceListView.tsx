import React, { useCallback, useMemo, useState } from 'react';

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
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<Invoice['status'] | 'all'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [page, setPage] = useState(1);

  const normalizedQuery = useMemo(() => search.trim().toLowerCase(), [search]);

  const filtered = useMemo(() => {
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
      if (normalizedQuery) {
        const haystack = `${invoice.id} ${invoice.recipient}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) {
          return false;
        }
      }
      return true;
    });
  }, [invoices, normalizedQuery, statusFilter, dateFrom, dateTo]);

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

  const pagination = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const startIndex = (currentPage - 1) * pageSize;
    return {
      totalPages,
      currentPage,
      pageItems: sorted.slice(startIndex, startIndex + pageSize),
    };
  }, [sorted, page, pageSize]);

  const { totalPages, currentPage, pageItems } = pagination;

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      } else {
        setSortKey(key);
        setSortDirection('asc');
      }
      setPage(1);
    },
    [sortKey]
  );

  const sortIndicator = useCallback(
    (key: SortKey) => {
      if (sortKey !== key) return '';
      return sortDirection === 'asc' ? ' \u2191' : ' \u2193';
    },
    [sortKey, sortDirection]
  );

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearch(e.target.value);
    setPage(1);
  }, []);

  const handleStatusChange = useCallback((e: React.ChangeEvent<HTMLSelectElement>) => {
    setStatusFilter(e.target.value as Invoice['status'] | 'all');
    setPage(1);
  }, []);

  const handleDateFromChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setDateFrom(e.target.value);
    setPage(1);
  }, []);

  const handleDateToChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setDateTo(e.target.value);
    setPage(1);
  }, []);

  const handlePreviousPage = useCallback(() => {
    setPage((p) => Math.max(1, p - 1));
  }, []);

  const handleNextPage = useCallback(() => {
    setPage((p) => Math.min(totalPages, p + 1));
  }, [totalPages]);

  const handleSortById = useCallback(() => handleSort('id'), [handleSort]);
  const handleSortByRecipient = useCallback(() => handleSort('recipient'), [handleSort]);
  const handleSortByAmount = useCallback(() => handleSort('amount'), [handleSort]);
  const handleSortByStatus = useCallback(() => handleSort('status'), [handleSort]);
  const handleSortByDate = useCallback(() => handleSort('date'), [handleSort]);

  const rows = useMemo(
    () =>
      pageItems.map((invoice) => (
        <tr key={invoice.id}>
          <td>{invoice.id}</td>
          <td>{invoice.recipient}</td>
          <td>{invoice.amount.toFixed(2)}</td>
          <td>{invoice.status}</td>
          <td>{invoice.date}</td>
        </tr>
      )),
    [pageItems]
  );

  return (
    <div className="invoice-list-view">
      <div className="invoice-list-filters">
        <input
          type="search"
          placeholder="Search by ID or recipient"
          aria-label="Search invoices"
          value={search}
          onChange={handleSearchChange}
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={handleStatusChange}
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
          onChange={handleDateFromChange}
        />
        <input
          type="date"
          aria-label="To date"
          value={dateTo}
          onChange={handleDateToChange}
        />
      </div>

      <table className="invoice-list-table">
        <thead>
          <tr>
            <th>
              <button type="button" onClick={handleSortById}>
                ID{sortIndicator('id')}
              </button>
            </th>
            <th>
              <button type="button" onClick={handleSortByRecipient}>
                Recipient{sortIndicator('recipient')}
              </button>
            </th>
            <th>
              <button type="button" onClick={handleSortByAmount}>
                Amount{sortIndicator('amount')}
              </button>
            </th>
            <th>
              <button type="button" onClick={handleSortByStatus}>
                Status{sortIndicator('status')}
              </button>
            </th>
            <th>
              <button type="button" onClick={handleSortByDate}>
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
            rows
          )}
        </tbody>
      </table>

      <div className="invoice-list-pagination">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={handlePreviousPage}
        >
          Previous
        </button>
        <span>
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={handleNextPage}
        >
          Next
        </button>
      </div>
    </div>
  );
};

export default InvoiceListView;
