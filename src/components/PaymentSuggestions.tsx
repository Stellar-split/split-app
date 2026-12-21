import { formatAmount } from "@stellar-split/sdk";
import type { Invoice } from "@stellar-split/sdk";
import {
  createRecommendationEngine,
  type Recommendation,
} from "../lib/aiMachineLearning";

interface Props {
  invoice: Invoice;
  total: bigint;
  publicKey: string | null;
  onSuggest: (amount: string) => void;
}

interface Suggestion {
  label: string;
  amount: bigint;
  show: boolean;
}

function buildFallbackSuggestions(
  invoice: Invoice,
  total: bigint,
  publicKey: string | null
): Suggestion[] {
  const remaining = total - invoice.funded;
  const half = remaining / 2n;

  const userShare = publicKey
    ? invoice.recipients.find((r) => r.address === publicKey)?.amount
    : null;

  return [
    {
      label: "Pay remaining",
      amount: remaining,
      show: remaining > 0n,
    },
    {
      label: "Pay 50%",
      amount: half,
      show: half > 0n,
    },
    {
      label: "Pay my share",
      amount: userShare ?? 0n,
      show: userShare !== null && userShare !== undefined && userShare > 0n,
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

  return (
    <div className="flex flex-wrap gap-2 mt-2">
      {suggestions.map(
        (s) =>
          s.show && (
            <button
              key={s.label}
              type="button"
              onClick={() => onSuggest(formatAmount(s.amount))}
              className="px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-xs font-medium text-indigo-300 transition-colors"
            >
              {s.label}: {formatAmount(s.amount)} USDC
            </button>
          )
      )}
    </div>
  );
}