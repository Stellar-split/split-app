"use client";

import React, { useMemo, useState } from "react";

export interface SplitRecipient {
  id: string;
  name: string;
  address?: string;
  percentage: number;
}

export interface InvoiceSplittingInterfaceProps {
  totalAmount: number;
  currency?: string;
  recipients?: SplitRecipient[];
  onChange?: (recipients: SplitRecipient[]) => void;
}

const createId = () =>
  `recipient-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const formatCurrency = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
};

export default function InvoiceSplittingInterface({
  totalAmount,
  currency = "USD",
  recipients: initialRecipients,
  onChange,
}: InvoiceSplittingInterfaceProps) {
  const [recipients, setRecipients] = useState<SplitRecipient[]>(
    initialRecipients && initialRecipients.length > 0
      ? initialRecipients
      : [{ id: createId(), name: "", address: "", percentage: 100 }]
  );

  const updateRecipients = (next: SplitRecipient[]) => {
    setRecipients(next);
    onChange?.(next);
  };

  const totalPercentage = useMemo(
    () => recipients.reduce((sum, r) => sum + (Number(r.percentage) || 0), 0),
    [recipients]
  );

  const remainingPercentage = Math.round((100 - totalPercentage) * 100) / 100;

  const errors = useMemo(() => {
    const list: string[] = [];
    if (recipients.length === 0) {
      list.push("At least one recipient is required.");
    }
    recipients.forEach((r, index) => {
      if (!r.name.trim()) {
        list.push(`Recipient ${index + 1}: name is required.`);
      }
      if (!Number.isFinite(r.percentage) || r.percentage < 0 || r.percentage > 100) {
        list.push(`Recipient ${index + 1}: percentage must be between 0 and 100.`);
      }
    });
    if (Math.abs(totalPercentage - 100) > 0.01) {
      list.push(
        `Percentages must total 100% (currently ${totalPercentage.toFixed(2)}%).`
      );
    }
    return list;
  }, [recipients, totalPercentage]);

  const isValid = errors.length === 0;

  const handleAddRecipient = () => {
    updateRecipients([
      ...recipients,
      { id: createId(), name: "", address: "", percentage: 0 },
    ]);
  };

  const handleRemoveRecipient = (id: string) => {
    updateRecipients(recipients.filter((r) => r.id !== id));
  };

  const handleFieldChange = (
    id: string,
    field: "name" | "address" | "percentage",
    value: string
  ) => {
    updateRecipients(
      recipients.map((r) => {
        if (r.id !== id) return r;
        if (field === "percentage") {
          const parsed = value === "" ? 0 : Number(value);
          return { ...r, percentage: Number.isNaN(parsed) ? 0 : parsed };
        }
        return { ...r, [field]: value };
      })
    );
  };

  const handleDistributeEvenly = () => {
    if (recipients.length === 0) return;
    const even = Math.floor((100 / recipients.length) * 100) / 100;
    const remainder = Math.round((100 - even * recipients.length) * 100) / 100;
    updateRecipients(
      recipients.map((r, index) => ({
        ...r,
        percentage: index === 0 ? Math.round((even + remainder) * 100) / 100 : even,
      }))
    );
  };

  return (
    <div className="invoice-splitting-interface space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Invoice Splitting</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleDistributeEvenly}
            className="rounded border px-3 py-1 text-sm"
          >
            Distribute Evenly
          </button>
          <button
            type="button"
            onClick={handleAddRecipient}
            className="rounded border px-3 py-1 text-sm"
          >
            Add Recipient
          </button>
        </div>
      </div>

      <div
        className="split-visualization"
        role="img"
        aria-label="Invoice split distribution"
      >
        <div className="flex h-6 w-full overflow-hidden rounded bg-gray-100">
          {recipients.map((r, index) => {
            const width = Math.max(0, Math.min(100, Number(r.percentage) || 0));
            const colors = [
              "bg-blue-500",
              "bg-green-500",
              "bg-purple-500",
              "bg-orange-500",
              "bg-pink-500",
            ];
            return (
              <div
                key={r.id}
                className={`${colors[index % colors.length]} h-full`}
                style={{ width: `${width}%` }}
                title={`${r.name || `Recipient ${index + 1}`}: ${width}%`}
              />
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-4 text-sm">
          {recipients.map((r, index) => {
            const amount = (totalAmount * (Number(r.percentage) || 0)) / 100;
            return (
              <span key={r.id} className="flex items-center gap-1">
                <span
                  className={`inline-block h-3 w-3 rounded-sm ${
                    [
                      "bg-blue-500",
                      "bg-green-500",
                      "bg-purple-500",
                      "bg-orange-500",
                      "bg-pink-500",
                    ][index % 5]
                  }`}
                />
                {r.name || `Recipient ${index + 1}`}: {formatCurrency(amount, currency)}
              </span>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        {recipients.map((r, index) => (
          <div
            key={r.id}
            className="grid grid-cols-1 gap-2 rounded border p-3 md:grid-cols-12 md:items-center"
          >
            <input
              type="text"
              aria-label={`Recipient ${index + 1} name`}
              placeholder="Recipient name"
              value={r.name}
              onChange={(e) => handleFieldChange(r.id, "name", e.target.value)}
              className="rounded border px-2 py-1 md:col-span-4"
            />
            <input
              type="text"
              aria-label={`Recipient ${index + 1} address`}
              placeholder="Address (optional)"
              value={r.address ?? ""}
              onChange={(e) => handleFieldChange(r.id, "address", e.target.value)}
              className="rounded border px-2 py-1 md:col-span-4"
            />
            <div className="flex items-center gap-1 md:col-span-3">
              <input
                type="number"
                aria-label={`Recipient ${index + 1} percentage`}
                min={0}
                max={100}
                step={0.01}
                value={r.percentage}
                onChange={(e) =>
                  handleFieldChange(r.id, "percentage", e.target.value)
                }
                className="w-24 rounded border px-2 py-1"
              />
              <span>%</span>
            </div>
            <button
              type="button"
              aria-label={`Remove recipient ${index + 1}`}
              onClick={() => handleRemoveRecipient(r.id)}
              className="rounded border px-2 py-1 text-sm text-red-600 md:col-span-1"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between text-sm">
        <span>
          Total allocated: <strong>{totalPercentage.toFixed(2)}%</strong>
        </span>
        <span>
          Remaining: <strong>{remainingPercentage.toFixed(2)}%</strong>
        </span>
      </div>

      {!isValid && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-700">
          <ul className="list-disc pl-5">
            {errors.map((error, i) => (
              <li key={i}>{error}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
