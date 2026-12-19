"use client";

import { useEffect, useMemo, useState } from "react";
import {
  TX_TYPE_LABELS,
  type TxDirection,
  type TxRecord,
  type TxType,
} from "@/lib/transactionHistory";

export type FilterMatchMode = "all" | "any";
export type TxStatusFilter = "all" | "successful" | "failed";

export interface TransactionFilterCriteria {
  search: string;
  types: TxType[];
  direction: TxDirection | "all";
  status: TxStatusFilter;
  asset: string;
  minAmount: string;
  maxAmount: string;
  dateFrom: string;
  dateTo: string;
  matchMode: FilterMatchMode;
}

export interface SavedTransactionFilter {
  id: string;
  name: string;
  criteria: TransactionFilterCriteria;
  createdAt: string;
}

export const DEFAULT_TX_FILTER_CRITERIA: TransactionFilterCriteria = {
  search: "",
  types: [],
  direction: "all",
  status: "all",
  asset: "",
  minAmount: "",
  maxAmount: "",
  dateFrom: "",
  dateTo: "",
  matchMode: "all",
};

const SAVED_FILTERS_KEY = "stellarsplit_tx_saved_filters_v1";

/**
 * Evaluates a list of transactions against structured filter criteria.
 * Supports both AND (`matchMode: "all"`) and OR (`matchMode: "any"`) evaluation
 * across active conditions.
 */
export function filterTransactions(
  transactions: TxRecord[],
  criteria: TransactionFilterCriteria,
): TxRecord[] {
  const searchTerm = criteria.search.trim().toLowerCase();
  const assetTerm = criteria.asset.trim().toLowerCase();
  const minAmt = criteria.minAmount !== "" ? Number(criteria.minAmount) : null;
  const maxAmt = criteria.maxAmount !== "" ? Number(criteria.maxAmount) : null;
  const fromMs = criteria.dateFrom ? new Date(`${criteria.dateFrom}T00:00:00.000Z`).getTime() : null;
  const toMs = criteria.dateTo ? new Date(`${criteria.dateTo}T23:59:59.999Z`).getTime() : null;

  const hasActivePredicates =
    Boolean(searchTerm) ||
    criteria.types.length > 0 ||
    criteria.direction !== "all" ||
    criteria.status !== "all" ||
    Boolean(assetTerm) ||
    (minAmt !== null && Number.isFinite(minAmt)) ||
    (maxAmt !== null && Number.isFinite(maxAmt)) ||
    (fromMs !== null && Number.isFinite(fromMs)) ||
    (toMs !== null && Number.isFinite(toMs));

  if (!hasActivePredicates) return transactions;

  return transactions.filter((tx) => {
    const checks: boolean[] = [];

    if (searchTerm) {
      const haystack = `${tx.hash} ${tx.memo} ${tx.counterparty} ${tx.from} ${tx.to} ${tx.asset}`.toLowerCase();
      checks.push(haystack.includes(searchTerm));
    }

    if (criteria.types.length > 0) {
      checks.push(criteria.types.includes(tx.type));
    }

    if (criteria.direction !== "all") {
      checks.push(tx.direction === criteria.direction);
    }

    if (criteria.status !== "all") {
      checks.push(criteria.status === "successful" ? tx.successful : !tx.successful);
    }

    if (assetTerm) {
      checks.push(tx.asset.toLowerCase() === assetTerm);
    }

    const numericAmount = Number(tx.amount);
    if (minAmt !== null && Number.isFinite(minAmt)) {
      checks.push(Number.isFinite(numericAmount) && numericAmount >= minAmt);
    }

    if (maxAmt !== null && Number.isFinite(maxAmt)) {
      checks.push(Number.isFinite(numericAmount) && numericAmount <= maxAmt);
    }

    const txTime = new Date(tx.createdAt).getTime();
    if (fromMs !== null && Number.isFinite(fromMs)) {
      checks.push(Number.isFinite(txTime) && txTime >= fromMs);
    }

    if (toMs !== null && Number.isFinite(toMs)) {
      checks.push(Number.isFinite(txTime) && txTime <= toMs);
    }

    return criteria.matchMode === "any"
      ? checks.some(Boolean)
      : checks.every(Boolean);
  });
}

export function loadSavedTransactionFilters(
  storageKey = SAVED_FILTERS_KEY,
): SavedTransactionFilter[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedTransactionFilters(
  filters: SavedTransactionFilter[],
  storageKey = SAVED_FILTERS_KEY,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(filters));
  } catch {
    // Ignore storage quota errors
  }
}

export interface TransactionFilterPanelProps {
  transactions: TxRecord[];
  onFilterChange?: (filtered: TxRecord[], criteria: TransactionFilterCriteria) => void;
  storageKey?: string;
}

const QUICK_FILTERS: Array<{
  id: string;
  label: string;
  patch: Partial<TransactionFilterCriteria>;
}> = [
  { id: "incoming", label: "Incoming", patch: { direction: "incoming" } },
  { id: "outgoing", label: "Outgoing", patch: { direction: "outgoing" } },
  { id: "failed", label: "Failed", patch: { status: "failed" } },
  { id: "large", label: "Large (>= 100)", patch: { minAmount: "100" } },
  { id: "usdc", label: "USDC", patch: { asset: "USDC" } },
];

export default function TransactionFilterPanel({
  transactions,
  onFilterChange,
  storageKey = SAVED_FILTERS_KEY,
}: TransactionFilterPanelProps) {
  const [criteria, setCriteria] = useState<TransactionFilterCriteria>(
    DEFAULT_TX_FILTER_CRITERIA,
  );
  const [savedFilters, setSavedFilters] = useState<SavedTransactionFilter[]>(() =>
    loadSavedTransactionFilters(storageKey),
  );
  const [presetName, setPresetName] = useState("");
  const [activeQuickFilter, setActiveQuickFilter] = useState<string | null>(null);

  const filteredTransactions = useMemo(
    () => filterTransactions(transactions, criteria),
    [transactions, criteria],
  );

  useEffect(() => {
    onFilterChange?.(filteredTransactions, criteria);
  }, [filteredTransactions, criteria, onFilterChange]);

  const updateCriteria = (patch: Partial<TransactionFilterCriteria>) => {
    setActiveQuickFilter(null);
    setCriteria((prev) => ({ ...prev, ...patch }));
  };

  const toggleType = (txType: TxType) => {
    setActiveQuickFilter(null);
    setCriteria((prev) => ({
      ...prev,
      types: prev.types.includes(txType)
        ? prev.types.filter((t) => t !== txType)
        : [...prev.types, txType],
    }));
  };

  const applyQuickFilter = (id: string, patch: Partial<TransactionFilterCriteria>) => {
    if (activeQuickFilter === id) {
      setActiveQuickFilter(null);
      setCriteria(DEFAULT_TX_FILTER_CRITERIA);
      return;
    }
    setActiveQuickFilter(id);
    setCriteria({ ...DEFAULT_TX_FILTER_CRITERIA, ...patch });
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    const next: SavedTransactionFilter[] = [
      ...savedFilters,
      {
        id: `preset-${Date.now()}`,
        name: trimmed,
        criteria,
        createdAt: new Date().toISOString(),
      },
    ];
    setSavedFilters(next);
    persistSavedTransactionFilters(next, storageKey);
    setPresetName("");
  };

  const handleLoadPreset = (preset: SavedTransactionFilter) => {
    setActiveQuickFilter(null);
    setCriteria(preset.criteria);
  };

  const handleDeletePreset = (id: string) => {
    const next = savedFilters.filter((f) => f.id !== id);
    setSavedFilters(next);
    persistSavedTransactionFilters(next, storageKey);
  };

  const handleReset = () => {
    setActiveQuickFilter(null);
    setCriteria(DEFAULT_TX_FILTER_CRITERIA);
  };

  return (
    <section
      aria-label="Transaction filtering"
      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">
            Transaction Filters
          </h3>
          <p data-testid="filtered-count" className="text-xs text-gray-500 dark:text-gray-400">
            Showing {filteredTransactions.length} of {transactions.length} transactions
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="rounded-lg border border-gray-300 dark:border-gray-700 px-3 py-1.5 text-xs font-medium hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          Reset Filters
        </button>
      </div>

      {/* Quick Filters */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Quick filters">
        {QUICK_FILTERS.map((qf) => {
          const isActive = activeQuickFilter === qf.id;
          return (
            <button
              key={qf.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => applyQuickFilter(qf.id, qf.patch)}
              className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                isActive
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              }`}
            >
              {qf.label}
            </button>
          );
        })}
      </div>

      {/* Search and Complex Query Mode */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <label className="block text-xs sm:col-span-2">
          <span className="text-gray-600 dark:text-gray-300">Search</span>
          <input
            type="search"
            aria-label="Search transactions"
            value={criteria.search}
            onChange={(e) => updateCriteria({ search: e.target.value })}
            placeholder="Hash, memo, address, asset..."
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs"
          />
        </label>

        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">Direction</span>
          <select
            aria-label="Direction"
            value={criteria.direction}
            onChange={(e) =>
              updateCriteria({ direction: e.target.value as TxDirection | "all" })
            }
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All directions</option>
            <option value="incoming">Incoming</option>
            <option value="outgoing">Outgoing</option>
            <option value="self">Self</option>
          </select>
        </label>

        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">Query Match Mode</span>
          <select
            aria-label="Query match mode"
            value={criteria.matchMode}
            onChange={(e) =>
              updateCriteria({ matchMode: e.target.value as FilterMatchMode })
            }
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          >
            <option value="all">Match ALL conditions (AND)</option>
            <option value="any">Match ANY condition (OR)</option>
          </select>
        </label>
      </div>

      {/* Advanced Criteria */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">Status</span>
          <select
            aria-label="Status"
            value={criteria.status}
            onChange={(e) =>
              updateCriteria({ status: e.target.value as TxStatusFilter })
            }
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All statuses</option>
            <option value="successful">Successful</option>
            <option value="failed">Failed</option>
          </select>
        </label>

        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">Asset</span>
          <input
            type="text"
            aria-label="Asset"
            value={criteria.asset}
            onChange={(e) => updateCriteria({ asset: e.target.value })}
            placeholder="XLM / USDC"
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          />
        </label>

        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">Min Amount</span>
          <input
            type="number"
            step="any"
            aria-label="Min amount"
            value={criteria.minAmount}
            onChange={(e) => updateCriteria({ minAmount: e.target.value })}
            placeholder="0"
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          />
        </label>

        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">Max Amount</span>
          <input
            type="number"
            step="any"
            aria-label="Max amount"
            value={criteria.maxAmount}
            onChange={(e) => updateCriteria({ maxAmount: e.target.value })}
            placeholder="1000"
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          />
        </label>

        <label className="block text-xs">
          <span className="text-gray-600 dark:text-gray-300">From Date</span>
          <input
            type="date"
            aria-label="From date"
            value={criteria.dateFrom}
            onChange={(e) => updateCriteria({ dateFrom: e.target.value })}
            className="mt-1 w-full rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-xs"
          />
        </label>
      </div>

      {/* Transaction Types */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">Types:</span>
        {(Object.keys(TX_TYPE_LABELS) as TxType[]).map((txType) => {
          const checked = criteria.types.includes(txType);
          return (
            <label
              key={txType}
              className="inline-flex items-center gap-1.5 text-xs text-gray-700 dark:text-gray-300 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleType(txType)}
              />
              {TX_TYPE_LABELS[txType]}
            </label>
          );
        })}
      </div>

      {/* Save Filter Preset */}
      <div className="border-t border-gray-200 dark:border-gray-700 pt-3 space-y-2">
        <form onSubmit={handleSavePreset} className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            aria-label="Filter preset name"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Save current filter as..."
            className="flex-1 min-w-[180px] rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-1.5 text-xs"
          />
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Save Filter
          </button>
        </form>

        {savedFilters.length > 0 && (
          <div className="flex flex-wrap gap-2" aria-label="Saved filters">
            {savedFilters.map((preset) => (
              <div
                key={preset.id}
                className="inline-flex items-center gap-1 rounded-full border border-gray-300 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2.5 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => handleLoadPreset(preset)}
                  className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {preset.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${preset.name}`}
                  onClick={() => handleDeletePreset(preset.id)}
                  className="text-gray-400 hover:text-red-500 ml-1"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
