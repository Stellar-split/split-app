import { memo, useMemo, useCallback } from "react";
import { truncateAddress, formatAmount } from "@stellar-split/sdk";
import type { Invoice } from "@stellar-split/sdk";
import FundingProgress from "./FundingProgress";
import StatusBadge from "./StatusBadge";
import DeadlineCountdown from "./DeadlineCountdown";
import TagPills from "./invoice/TagPills";
import Link from "next/link";
import AmountDisplay from "@/components/invoice/AmountDisplay";
import { getRelativeAge } from "@/lib/dateUtils";
import OptimizedImage from "@/components/OptimizedImage";

interface Props {
  invoice: Invoice;
  displayNumber?: string;
  onShareQR?: () => void;
  onCompareToggle?: (id: string, checked: boolean) => void;
  isComparing?: boolean;
  isChecked?: boolean;
  /** Tags applied to this invoice, rendered as colour-coded pills. */
  tags?: string[];
}

/**
 * InvoiceCard — summary card showing recipients, total, funded %, and status.
 * Optionally includes a compare checkbox when in compare mode.
 */
function InvoiceCard({ invoice, displayNumber, onShareQR, onCompareToggle, isComparing, isChecked, tags = [] }: Props) {
  const total = useMemo(
    () => invoice.recipients.reduce((s, r) => s + r.amount, 0n),
    [invoice.recipients]
  );
  const deadlineLabel = useMemo(
    () => new Date(invoice.deadline * 1000).toLocaleDateString(),
    [invoice.deadline]
  );
  const createdDate = useMemo(
    () => new Date(parseInt(invoice.id) * 1000 || 0), // Rough estimate from id
    [invoice.id]
  );
  const isOverdue = useMemo(
    () =>
      invoice.deadline > 0 &&
      invoice.deadline < Math.floor(Date.now() / 1000) &&
      (invoice.status === "Pending" || (invoice.status as string) === "Active"),
    [invoice.deadline, invoice.status]
  );
  const handleShareClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onShareQR?.();
    },
    [onShareQR]
  );
  const handleCompareChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onCompareToggle?.(invoice.id, e.target.checked);
    },
    [onCompareToggle, invoice.id]
  );

  return (
    <div className={`bg-gray-100 dark:bg-gray-900 rounded-xl p-4 sm:p-5 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors min-w-0 ${isComparing ? "relative" : "cursor-pointer"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isComparing && (
            <input
              type="checkbox"
              checked={isChecked || false}
              onChange={handleCompareChange}
              className="w-5 h-5 cursor-pointer rounded border-gray-400 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 shrink-0"
              aria-label={`Compare invoice ${invoice.id}`}
            />
          )}
          <span className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">
            Invoice #{invoice.id}
            {displayNumber && (
              <span className="ml-2 text-xs font-mono text-indigo-600 dark:text-indigo-400">
                ({displayNumber})
              </span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-2 relative z-20 pointer-events-auto">
          {onShareQR && (
            <button
              type="button"
              onClick={handleShareClick}
              className="p-1 rounded-md bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-750 text-gray-600 dark:text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:text-white dark:hover:text-gray-100 transition-colors border border-gray-300 dark:border-gray-700"
              aria-label={`Share Invoice #${invoice.id} via QR code`}
              title="Share via QR Code"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zM17 5h2a1 1 0 011 1v2a1 1 0 01-1 1h-2a1 1 0 01-1-1V6a1 1 0 011-1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
              </svg>
            </button>
          )}
          <StatusBadge status={invoice.status as any} size="sm" />
          {isOverdue && (
            <span
              role="status"
              aria-label="Status: Overdue"
              className="inline-flex items-center gap-1 rounded-full font-semibold text-xs px-2 py-0.5 bg-red-500/20 text-red-400"
            >
              Overdue
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 mb-3">
        <OptimizedImage
          src={`/api/avatar/${encodeURIComponent(invoice.token || "USDC")}`}
          alt={`${invoice.token || "USDC"} token logo`}
          width={20}
          height={20}
          className="rounded-full shrink-0"
          sizes="20px"
          priority={false}
        />
        <p className="text-xs text-gray-500">
          Created {getRelativeAge(createdDate)} · Due {deadlineLabel}
        </p>
      </div>

      {tags.length > 0 && <TagPills tags={tags} max={4} className="mb-3" />}

      <div className="flex flex-wrap gap-1 mb-3">
        {invoice.recipients.map((r, i) => (
          <span
            key={i}
            className="text-xs bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-400 px-2 py-0.5 rounded font-mono truncate max-w-[140px]"
          >
            {truncateAddress(r.address)}
          </span>
        ))}
      </div>

      <FundingProgress
        funded={invoice.funded}
        total={total}
        token={invoice.token || "USDC"}
        compact
      />

      <div className="flex justify-between items-start text-xs text-gray-500 mt-1">
        <span>{formatAmount(invoice.funded)} USDC funded</span>
        <span className="text-right">
          Total: <AmountDisplay amount={total} className="text-xs" />
        </span>
      </div>

      {invoice.deadline > 0 && (
        <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-200 dark:border-gray-800">
          <span className="text-xs text-gray-500">Deadline</span>
          <DeadlineCountdown deadline={invoice.deadline} compact />
        </div>
      )}
      <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-800">
        <Link
          href={`/invoice/new?from=${invoice.id}`}
          className="text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 transition-colors"
        >
          Duplicate
        </Link>
      </div>
    </div>
  );
}

// Grids of these render dozens at a time (dashboard, search results); memo
// skips re-rendering cards whose own props haven't changed when a sibling's
// state (search text, filters, selection) updates the parent.
export default memo(InvoiceCard);
