import React, { useMemo, useState } from 'react';

export interface Column<T> {
  key: string;
  header: string;
  accessor?: (row: T) => unknown;
  sortable?: boolean;
  filterable?: boolean;
  filterType?: 'text' | 'select';
  filterOptions?: string[];
  render?: (row: T) => React.ReactNode;
}

export interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  pageSize?: number;
  pageSizeOptions?: number[];
  initialSortKey?: string;
  initialSortDirection?: 'asc' | 'desc';
  emptyMessage?: string;
  className?: string;
}

type SortDirection = 'asc' | 'desc';

function getValue<T>(row: T, column: Column<T>): unknown {
  if (column.accessor) {
    return column.accessor(row);
  }
  return (row as Record<string, unknown>)[column.key];
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return a === b ? 0 : a ? 1 : -1;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<T>({
  data,
  columns,
  pageSize: initialPageSize = 10,
  pageSizeOptions = [5, 10, 25, 50],
  initialSortKey,
  initialSortDirection = 'asc',
  emptyMessage = 'No data available',
  className,
}: DataTableProps<T>) {
  const [sortKey, setSortKey] = useState<string | null>(initialSortKey ?? null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(initialSortDirection);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const handleSort = (column: Column<T>) => {
    if (!column.sortable) return;
    if (sortKey === column.key) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(column.key);
      setSortDirection('asc');
    }
    setPage(1);
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const filteredData = useMemo(() => {
    const activeFilters = Object.entries(filters).filter(([, value]) => value.trim() !== '');
    if (activeFilters.length === 0) return data;

    return data.filter((row) =>
      activeFilters.every(([key, filterValue]) => {
        const column = columns.find((col) => col.key === key);
        if (!column) return true;
        const raw = getValue(row, column);
        const value = raw === null || raw === undefined ? '' : String(raw);
        if (column.filterType === 'select') {
          return value === filterValue;
        }
        return value.toLowerCase().includes(filterValue.toLowerCase());
      })
    );
  }, [data, columns, filters]);

  const sortedData = useMemo(() => {
    if (!sortKey) return filteredData;
    const column = columns.find((col) => col.key === sortKey);
    if (!column) return filteredData;

    const sorted = [...filteredData].sort((a, b) => {
      const result = compareValues(getValue(a, column), getValue(b, column));
      return sortDirection === 'asc' ? result : -result;
    });
    return sorted;
  }, [filteredData, columns, sortKey, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, currentPage, pageSize]);

  const handlePageSizeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const newSize = Number(event.target.value);
    setPageSize(newSize);
    setPage(1);
  };

  return (
    <div className={className} data-testid="data-table">
      <table>
        <thead>
          <tr>
            {columns.map((column) => {
              const isSorted = sortKey === column.key;
              const ariaSort = isSorted
                ? sortDirection === 'asc'
                  ? 'ascending'
                  : 'descending'
                : 'none';
              return (
                <th
                  key={column.key}
                  aria-sort={column.sortable ? ariaSort : undefined}
                  onClick={column.sortable ? () => handleSort(column) : undefined}
                  style={column.sortable ? { cursor: 'pointer' } : undefined}
                >
                  <span>{column.header}</span>
                  {column.sortable && (
                    <span data-testid={`sort-indicator-${column.key}`} aria-hidden="true">
                      {isSorted ? (sortDirection === 'asc' ? ' ▲' : ' ▼') : ' ↕'}
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
          {columns.some((col) => col.filterable) && (
            <tr>
              {columns.map((column) => (
                <th key={`filter-${column.key}`}>
                  {column.filterable &&
                    (column.filterType === 'select' ? (
                      <select
                        aria-label={`Filter ${column.header}`}
                        value={filters[column.key] ?? ''}
                        onChange={(e) => handleFilterChange(column.key, e.target.value)}
                      >
                        <option value="">All</option>
                        {(column.filterOptions ?? []).map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        aria-label={`Filter ${column.header}`}
                        placeholder={`Filter ${column.header}`}
                        value={filters[column.key] ?? ''}
                        onChange={(e) => handleFilterChange(column.key, e.target.value)}
                      />
                    ))}
                </th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {paginatedData.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{emptyMessage}</td>
            </tr>
          ) : (
            paginatedData.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((column) => (
                  <td key={column.key}>
                    {column.render
                      ? column.render(row)
                      : (() => {
                          const value = getValue(row, column);
                          return value === null || value === undefined ? '' : String(value);
                        })()}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div data-testid="pagination">
        <label>
          Rows per page:
          <select
            aria-label="Rows per page"
            value={pageSize}
            onChange={handlePageSizeChange}
          >
            {pageSizeOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={currentPage <= 1}
        >
          Previous
        </button>
        <span data-testid="page-indicator">
          Page {currentPage} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          disabled={currentPage >= totalPages}
        >
          Next
        </button>
      </div>
    </div>
  );
}

export default DataTable;