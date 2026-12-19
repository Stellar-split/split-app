"use client";

import React, { useMemo, useState } from "react";

export interface SplitRecipient {
  id: string;
  name: string;
  email?: string;
  percentage: number;
}

export interface InvoiceSplittingInterfaceProps {
  totalAmount: number;
  currency?: string;
  recipients?: SplitRecipient[];
  onChange?: (recipients: SplitRecipient[]) => void;
}

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `recipient-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const formatCurrency = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

const DEFAULT_RECIPIENTS: SplitRecipient[] = [
  { id: createId(), name: "", email: "", percentage: 100 },
];

export default function InvoiceSplittingInterface({
  totalAmount,
  currency = "USD",
  recipients: initialRecipients,
  onChange,
}: InvoiceSplittingInterfaceProps) {
  const [recipients, setRecipients] = useState<SplitRecipient[]>(
    initialRecipients && initialRecipients.length > 0
      ? initialRecipients
      : DEFAULT_RECIPIENTS
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const updateRecipients = (next: SplitRecipient[]) => {
    setRecipients(next);
    onChange?.(next);
  };

  const totalPercentage = useMemo(
    () => recipients.reduce((sum, r) => sum + (Number.isFinite(r.percentage) ? r.percentage : 0), 0),
    [recipients]
  );

  const remainingPercentage = Math.round((100 - totalPercentage) * 100) / 100;

  const validate = (list: SplitRecipient[]): Record<string, string> => {
    const nextErrors: Record<string, string> = {};
    const seenEmails = new Set<string>();

    list.forEach((recipient) => {
      if (!recipient.name.trim()) {
        nextErrors[`${recipient.id}-name`] = "Recipient name is required.";
      }
      if (recipient.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email)) {
        nextErrors[`${recipient.id}-email`] = "Enter a valid email address.";
      }
      if (recipient.email) {
        const key = recipient.email.trim().toLowerCase();
        if (seenEmails.has(key)) {
          nextErrors[`${recipient.id}-email`] = "Duplicate recipient email.";
        }
        seenEmails.add(key);
      }
      if (!Number.isFinite(recipient.percentage) || recipient.percentage < 0 || recipient.percentage > 100) {
        nextErrors[`${recipient.id}-percentage`] = "Percentage must be between 0 and 100.";
      }
    });

    const sum = list.reduce((acc, r) => acc + (Number.isFinite(r.percentage) ? r.percentage : 0), 0);
    if (Math.abs(sum - 100) > 0.01) {
      nextErrors.total = `Percentages must total 100% (currently ${Math.round(sum * 100) / 100}%).`;
    }

    return nextErrors;
  };

  const handleFieldChange = (
    id: string,
    field: keyof SplitRecipient,
    value: string | number
  ) => {
    const next = recipients.map((recipient) =>
      recipient.id === id ? { ...recipient, [field]: value } : recipient
    );
    updateRecipients(next);
    setErrors(validate(next));
  };

  const handleAddRecipient = () => {
    const next = [
      ...recipients,
      { id: createId(), name: "", email: "", percentage: 0 },
    ];
    updateRecipients(next);
    setErrors(validate(next));
  };

  const handleRemoveRecipient = (id: string) => {
    if (recipients.length <= 1) return;
    const next = recipients.filter((recipient) => recipient.id !== id);
    updateRecipients(next);
    setErrors(validate(next));
  };

  const handlePercentageChange = (id: string, raw: string) => {
    const parsed = raw === "" ? 0 : Number(raw);
    handleFieldChange(id, "percentage", Number.isNaN(parsed) ? 0 : parsed);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Invoice Splitting</h2>
        <p className="text-sm text-gray-500">
          Configure how {formatCurrency(totalAmount, currency)} is distributed across recipients.
        </p>
      </div>

      <div aria-label="Split visualization" className="space-y-2">
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-gray-200">
          {recipients.map((recipient, index) => {
            const width = Math.max(0, Math.min(100, recipient.percentage));
            const colors = [
              "bg-blue-500",
              "bg-emerald-500",
              "bg-amber-500",
              "bg-purple-500",
              "bg-rose-500",
            ];
            return (
              <div
                key={recipient.id}
                className={colors[index % colors.length]}
                style={{ width: `${width}%` }}
                title={`${recipient.name || "Unnamed"}: ${width}%`}
              />
            );
          })}
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-gray-600">
          {recipients.map((recipient, index) => {
            const colors = [
              "bg-blue-500",
              "bg-emerald-500",
              "bg-amber-500",
              "bg-purple-500",
              "bg-rose-500",
            ];
            return (
              <span key={recipient.id} className="inline-flex items-center gap-1">
                <span className={`inline-block h-2 w-2 rounded-full ${colors[index % colors.length]}`} />
                {recipient.name || `Recipient ${index + 1}`}: {recipient.percentage}%
              </span>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        {recipients.map((recipient, index) => {
          const amount = (totalAmount * (Number.isFinite(recipient.percentage) ? recipient.percentage : 0)) / 100;
          return (
            <div key={recipient.id} className="rounded-lg border border-gray-200 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-medium">Recipient {index + 1}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveRecipient(recipient.id)}
                  disabled={recipients.length <= 1}
                  className="text-sm text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Remove
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor={`${recipient.id}-name`}>
                    Name
                  </label>
                  <input
                    id={`${recipient.id}-name`}
                    type="text"
                    value={recipient.name}
                    onChange={(e) => handleFieldChange(recipient.id, "name", e.target.value)}
                    placeholder="Recipient name"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  />
                  {errors[`${recipient.id}-name`] && (
                    <p className="mt-1 text-xs text-red-600">{errors[`${recipient.id}-name`]}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor={`${recipient.id}-email`}>
                    Email
                  </label>
                  <input
                    id={`${recipient.id}-email`}
                    type="email"
                    value={recipient.email ?? ""}
                    onChange={(e) => handleFieldChange(recipient.id, "email", e.target.value)}
                    placeholder="name@example.com"
                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                  />
                  {errors[`${recipient.id}-email`] && (
                    <p className="mt-1 text-xs text-red-600">{errors[`${recipient.id}-email`]}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700" htmlFor={`${recipient.id}-percentage`}>
                    Percentage
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`${recipient.id}-percentage`}
                      type="number"
                      min={0}
                      max={100}
                      step={0.01}
                      value={recipient.percentage}
                      onChange={(e) => handlePercentageChange(recipient.id, e.target.value)}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                    />
                    <span className="text-sm text-gray-500">%</span>
                  </div>
                  {errors[`${recipient.id}-percentage`] && (
                    <p className="mt-1 text-xs text-red-600">{errors[`${recipient.id}-percentage`]}</p>
                  )}
                  <p className="mt-1 text-xs text-gray-500">
                    {formatCurrency(amount, currency)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleAddRecipient}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium"
        >
          Add recipient
        </button>
        <div className="text-sm">
          <span className={remainingPercentage === 0 ? "text-emerald-600" : "text-amber-600"}>
            {remainingPercentage === 0
              ? "100% allocated"
              : `${remainingPercentage}% remaining`}
          </span>
        </div>
      </div>

      {errors.total && (
        <p role="alert" className="text-sm text-red-600">
          {errors.total}
        </p>
      )}
    </div>
  );
}
