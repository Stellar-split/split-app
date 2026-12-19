'use client';

import { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';

interface Recipient {
  id: string;
  name: string;
  percentage: number;
}

const createRecipient = (index: number): Recipient => ({
  id: `recipient-${Date.now()}-${index}`,
  name: '',
  percentage: 0,
});

export default function InvoiceSplitPage() {
  const params = useParams<{ id: string }>();
  const invoiceId = params?.id ?? '';

  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [recipients, setRecipients] = useState<Recipient[]>([
    { id: 'recipient-initial', name: '', percentage: 100 },
  ]);
  const [errors, setErrors] = useState<string[]>([]);

  const totalPercentage = useMemo(
    () => recipients.reduce((sum, r) => sum + (Number.isFinite(r.percentage) ? r.percentage : 0), 0),
    [recipients],
  );

  const validationErrors = useMemo(() => {
    const list: string[] = [];
    if (recipients.length === 0) {
      list.push('At least one recipient is required.');
    }
    recipients.forEach((r, i) => {
      if (!r.name.trim()) {
        list.push(`Recipient ${i + 1} must have a name.`);
      }
      if (!Number.isFinite(r.percentage) || r.percentage < 0 || r.percentage > 100) {
        list.push(`Recipient ${i + 1} percentage must be between 0 and 100.`);
      }
    });
    if (Math.abs(totalPercentage - 100) > 0.01) {
      list.push(`Percentages must total 100% (currently ${totalPercentage.toFixed(2)}%).`);
    }
    return list;
  }, [recipients, totalPercentage]);

  const handleAddRecipient = () => {
    setRecipients((prev) => [...prev, createRecipient(prev.length)]);
  };

  const handleRemoveRecipient = (id: string) => {
    setRecipients((prev) => prev.filter((r) => r.id !== id));
  };

  const handleNameChange = (id: string, name: string) => {
    setRecipients((prev) => prev.map((r) => (r.id === id ? { ...r, name } : r)));
  };

  const handlePercentageChange = (id: string, value: string) => {
    const parsed = value === '' ? 0 : Number(value);
    setRecipients((prev) =>
      prev.map((r) => (r.id === id ? { ...r, percentage: Number.isFinite(parsed) ? parsed : 0 } : r)),
    );
  };

  const handleValidate = () => {
    setErrors(validationErrors);
  };

  const amountFor = (percentage: number) =>
    Number.isFinite(totalAmount) ? (totalAmount * percentage) / 100 : 0;

  return (
    <main className="mx-auto max-w-3xl p-6">
      <h1 className="mb-4 text-2xl font-semibold">Invoice Splitting</h1>
      <p className="mb-6 text-sm text-gray-600">Invoice ID: {invoiceId}</p>

      <section className="mb-6">
        <label className="mb-1 block text-sm font-medium" htmlFor="total-amount">
          Total Invoice Amount
        </label>
        <input
          id="total-amount"
          type="number"
          min={0}
          step="0.01"
          value={totalAmount}
          onChange={(e) => setTotalAmount(Number(e.target.value) || 0)}
          className="w-full rounded border px-3 py-2"
        />
      </section>

      <section className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-medium">Recipients</h2>
          <button
            type="button"
            onClick={handleAddRecipient}
            className="rounded bg-blue-600 px-3 py-1 text-sm text-white"
          >
            Add Recipient
          </button>
        </div>

        <ul className="space-y-3">
          {recipients.map((recipient, index) => (
            <li key={recipient.id} className="flex items-center gap-2">
              <input
                type="text"
                aria-label={`Recipient ${index + 1} name`}
                placeholder="Recipient name"
                value={recipient.name}
                onChange={(e) => handleNameChange(recipient.id, e.target.value)}
                className="flex-1 rounded border px-3 py-2"
              />
              <input
                type="number"
                aria-label={`Recipient ${index + 1} percentage`}
                min={0}
                max={100}
                step="0.01"
                value={recipient.percentage}
                onChange={(e) => handlePercentageChange(recipient.id, e.target.value)}
                className="w-24 rounded border px-3 py-2"
              />
              <span className="w-6 text-sm">%</span>
              <button
                type="button"
                onClick={() => handleRemoveRecipient(recipient.id)}
                className="rounded border px-2 py-1 text-sm text-red-600"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-medium">Split Visualization</h2>
        <div className="flex h-6 w-full overflow-hidden rounded bg-gray-200">
          {recipients.map((recipient, index) => (
            <div
              key={recipient.id}
              title={`${recipient.name || `Recipient ${index + 1}`}: ${recipient.percentage}%`}
              style={{ width: `${Math.max(0, Math.min(100, recipient.percentage))}%` }}
              className="h-full bg-blue-500"
            />
          ))}
        </div>
        <ul className="mt-3 space-y-1 text-sm">
          {recipients.map((recipient, index) => (
            <li key={recipient.id} className="flex justify-between">
              <span>{recipient.name || `Recipient ${index + 1}`}</span>
              <span>
                {recipient.percentage}% — {amountFor(recipient.percentage).toFixed(2)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-gray-600">
          Total allocated: {totalPercentage.toFixed(2)}%
        </p>
      </section>

      <button
        type="button"
        onClick={handleValidate}
        className="rounded bg-green-600 px-4 py-2 text-white"
      >
        Validate Split
      </button>

      {errors.length > 0 && (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-red-600" role="alert">
          {errors.map((error, i) => (
            <li key={i}>{error}</li>
          ))}
        </ul>
      )}
    </main>
  );
}
