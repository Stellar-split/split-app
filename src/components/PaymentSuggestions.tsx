import { formatAmount } from "@stellar-split/sdk";
import type { Invoice } from "@stellar-split/sdk";
import { recommend, recordFeedback } from "../lib/aiFeatures";

interface Props {
  invoice: Invoice;
  total: bigint;
  publicKey: string | null;
  onSuggest: (amount: string) => void;
}

interface Suggestion {
  id: string;
  label: string;
  amount: bigint;
  show: boolean;
}

export default function PaymentSuggestions({
  invoice,
  total,
  publicKey,
  onSuggest,
}: Props) {
  const remaining = total - invoice.funded;
  const half = remaining / 2n;

  const userShare = publicKey
    ? invoice.recipients.find((r) => r.address === publicKey)?.amount
    : null;

  const candidates: Suggestion[] = [
    {
      id: "remaining",
      label: "Pay remaining",
      amount: remaining,
      show: remaining > 0n,
    },
    {
      id: "half",
      label: "Pay 50%",
      amount: half,
      show: half > 0n,
    },
    {
      id: "share",
      label: "Pay my share",
      amount: userShare ?? 0n,
      show: Boolean(userShare && userShare > 0n),
    },
  ];
}

function toBigIntAmount(amount: number | bigint | string): bigint {
  if (typeof amount === "bigint") return amount;
  if (typeof amount === "number") {
    if (!Number.isFinite(amount)) return 0n;
    return BigInt(Math.max(0, Math.round(amount)));
  }
  try {
    return BigInt(amount);
  } catch {
    return 0n;
  }
}

function buildEngineSuggestions(
  invoice: Invoice,
  total: bigint,
  publicKey: string | null
): Suggestion[] | null {
  try {
    const engine = createRecommendationEngine();
    const remaining = total - invoice.funded;
    const userShare = publicKey
      ? invoice.recipients.find((r) => r.address === publicKey)?.amount ?? null
      : null;

    const recommendations: Recommendation[] = engine.recommend({
      invoice,
      total,
      remaining,
      publicKey,
      userShare,
    });

    if (!Array.isArray(recommendations) || recommendations.length === 0) {
      return null;
    }

    const suggestions = recommendations
      .map((rec) => {
        const amount = toBigIntAmount(rec.amount);
        return {
          label: rec.label,
          amount,
          show: amount > 0n && amount <= remaining,
        };
      })
      .filter((s) => s.show);

    return suggestions.length > 0 ? suggestions : null;
  } catch {
    return null;
  }
}

export default function PaymentSuggestions({
  invoice,
  total,
  publicKey,
  onSuggest,
}: Props) {
  const engineSuggestions = buildEngineSuggestions(invoice, total, publicKey);
  const suggestions =
    engineSuggestions ?? buildFallbackSuggestions(invoice, total, publicKey);

  const visible = candidates.filter((c) => c.show);

  const ranked = recommend(
    visible.map((c) => ({
      id: c.id,
      label: c.label,
      amount: Number(c.amount),
    })),
    {
      invoiceId: invoice.id,
      remaining: Number(remaining),
      total: Number(total),
      userShare: userShare ? Number(userShare) : null,
    }
  );

  const ordered = ranked
    .map((r) => visible.find((c) => c.id === r.id))
    .filter((c): c is Suggestion => Boolean(c));

  const handleSelect = (s: Suggestion) => {
    recordFeedback({
      suggestionId: s.id,
      invoiceId: invoice.id,
      amount: Number(s.amount),
      action: "selected",
    });
    onSuggest(formatAmount(s.amount));
  };

  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {ordered.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => handleSelect(s)}
          className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-medium text-indigo-300 transition-colors"
        >
          {s.label}: {formatAmount(s.amount)} USDC
        </button>
      ))}
    </div>
  );
}