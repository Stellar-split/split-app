"use client";

import { useMemo, useState } from "react";
import { FALLBACK_BASE_FEE, useFeeEstimate } from "@/hooks/useFeeEstimate";

export type FeeTierId = "economy" | "standard" | "priority";
export type FeeDisplayMode = "detailed" | "compact";
export type FeeUnitOption = "both" | "xlm" | "stroops";

export const STROOPS_PER_XLM = 10_000_000;

export interface FeeTierEstimate {
  id: FeeTierId;
  label: string;
  confirmationTime: string;
  stroopsPerOp: number;
  totalStroops: number;
  totalXlm: string;
  totalUsd?: string;
  /** Difference in stroops compared to the economy tier. */
  deltaFromEconomyStroops: number;
}

export interface FeeBreakdown {
  operationCount: number;
  baseFeeStroops: number;
  operationFeeStroops: number;
  tierPremiumStroops: number;
  totalStroops: number;
  totalXlm: string;
  totalUsd?: string;
}

export interface FeeCalculationInput {
  operationCount?: number;
  baseFeeStroops?: number;
  medianFeeStroops?: number;
  p90FeeStroops?: number;
  xlmPriceUsd?: number;
}

export interface FeeCalculationResult {
  tiers: Record<FeeTierId, FeeTierEstimate>;
  getBreakdown: (tierId: FeeTierId) => FeeBreakdown;
}

export function stroopsToXlm(stroops: number): string {
  return (stroops / STROOPS_PER_XLM).toFixed(7);
}

function formatUsd(xlm: number, xlmPriceUsd?: number): string | undefined {
  if (xlmPriceUsd === undefined || !Number.isFinite(xlmPriceUsd) || xlmPriceUsd <= 0) {
    return undefined;
  }
  return `$${(xlm * xlmPriceUsd).toFixed(6)}`;
}

/**
 * Computes Stellar network fee tiers (economy, standard, priority) and
 * a per-tier breakdown scaled by `operationCount`.
 */
export function calculateFeeEstimate({
  operationCount = 1,
  baseFeeStroops = FALLBACK_BASE_FEE,
  medianFeeStroops,
  p90FeeStroops,
  xlmPriceUsd,
}: FeeCalculationInput): FeeCalculationResult {
  const ops = Math.max(1, Math.floor(operationCount));
  const economyPerOp = Math.max(1, Math.round(baseFeeStroops));
  const standardPerOp = Math.max(economyPerOp, Math.round(medianFeeStroops ?? economyPerOp * 1.5));
  const priorityPerOp = Math.max(standardPerOp, Math.round(p90FeeStroops ?? standardPerOp * 2));

  const buildTier = (
    id: FeeTierId,
    label: string,
    confirmationTime: string,
    stroopsPerOp: number,
  ): FeeTierEstimate => {
    const totalStroops = stroopsPerOp * ops;
    const xlmNum = totalStroops / STROOPS_PER_XLM;
    return {
      id,
      label,
      confirmationTime,
      stroopsPerOp,
      totalStroops,
      totalXlm: xlmNum.toFixed(7),
      totalUsd: formatUsd(xlmNum, xlmPriceUsd),
      deltaFromEconomyStroops: totalStroops - economyPerOp * ops,
    };
  };

  const tiers: Record<FeeTierId, FeeTierEstimate> = {
    economy: buildTier("economy", "Economy", "~10–15s", economyPerOp),
    standard: buildTier("standard", "Standard", "~5s", standardPerOp),
    priority: buildTier("priority", "Priority", "~3s", priorityPerOp),
  };

  const getBreakdown = (tierId: FeeTierId): FeeBreakdown => {
    const tier = tiers[tierId];
    const baseTotal = economyPerOp;
    const extraOpsFee = economyPerOp * (ops - 1);
    const tierPremiumStroops = Math.max(0, tier.totalStroops - economyPerOp * ops);
    return {
      operationCount: ops,
      baseFeeStroops: baseTotal,
      operationFeeStroops: extraOpsFee,
      tierPremiumStroops,
      totalStroops: tier.totalStroops,
      totalXlm: tier.totalXlm,
      totalUsd: tier.totalUsd,
    };
  };

  return { tiers, getBreakdown };
}

export interface FeeEstimationDisplayProps {
  operationCount?: number;
  xlmPriceUsd?: number;
  initialTier?: FeeTierId;
  initialDisplayMode?: FeeDisplayMode;
  initialUnit?: FeeUnitOption;
  onSelectTier?: (tier: FeeTierEstimate) => void;
}

function formatFeeValue(
  stroops: number,
  xlm: string,
  unit: FeeUnitOption,
): string {
  if (unit === "stroops") return `${stroops} stroops`;
  if (unit === "xlm") return `${xlm} XLM`;
  return `${xlm} XLM (${stroops} stroops)`;
}

export default function FeeEstimationDisplay({
  operationCount = 1,
  xlmPriceUsd,
  initialTier = "standard",
  initialDisplayMode = "detailed",
  initialUnit = "both",
  onSelectTier,
}: FeeEstimationDisplayProps) {
  const { baseFee, medianFee, p90Fee, loading, error } = useFeeEstimate();
  const [selectedTier, setSelectedTier] = useState<FeeTierId>(initialTier);
  const [displayMode, setDisplayMode] = useState<FeeDisplayMode>(initialDisplayMode);
  const [unit, setUnit] = useState<FeeUnitOption>(initialUnit);

  const calculation = useMemo(
    () =>
      calculateFeeEstimate({
        operationCount,
        baseFeeStroops: baseFee ?? FALLBACK_BASE_FEE,
        medianFeeStroops: medianFee,
        p90FeeStroops: p90Fee,
        xlmPriceUsd,
      }),
    [operationCount, baseFee, medianFee, p90Fee, xlmPriceUsd],
  );

  if (loading) {
    return (
      <section
        aria-label="Fee estimation"
        className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4"
      >
        <p role="status" className="text-sm text-gray-500 dark:text-gray-400">
          Calculating network fee estimates…
        </p>
      </section>
    );
  }

  const activeTier = calculation.tiers[selectedTier];
  const breakdown = calculation.getBreakdown(selectedTier);
  const tierList = Object.values(calculation.tiers);

  const handleSelectTier = (tier: FeeTierEstimate) => {
    setSelectedTier(tier.id);
    onSelectTier?.(tier);
  };

  return (
    <section
      aria-label="Fee estimation"
      className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
            Network Fee Estimation
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Estimated fee for {breakdown.operationCount} operation
            {breakdown.operationCount === 1 ? "" : "s"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Display mode" className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 p-0.5">
            {(["detailed", "compact"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={displayMode === mode}
                onClick={() => setDisplayMode(mode)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                  displayMode === mode
                    ? "bg-indigo-600 text-white"
                    : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <label className="sr-only" htmlFor="fee-unit-select">
            Fee unit
          </label>
          <select
            id="fee-unit-select"
            aria-label="Fee unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value as FeeUnitOption)}
            className="rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-2 py-1 text-xs text-gray-700 dark:text-gray-200"
          >
            <option value="both">XLM + Stroops</option>
            <option value="xlm">XLM only</option>
            <option value="stroops">Stroops only</option>
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-amber-600 dark:text-amber-400">
          Live fee stats unavailable; using fallback base fee estimates.
        </p>
      )}

      {/* Selected fee summary */}
      <div className="rounded-lg bg-gray-50 dark:bg-gray-800/60 px-3 py-2.5 flex items-center justify-between">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
          Selected ({activeTier.label} · {activeTier.confirmationTime})
        </span>
        <span data-testid="selected-fee-total" className="text-sm font-mono font-semibold text-gray-900 dark:text-white">
          {formatFeeValue(activeTier.totalStroops, activeTier.totalXlm, unit)}
          {activeTier.totalUsd ? ` · ${activeTier.totalUsd}` : ""}
        </span>
      </div>

      {displayMode === "detailed" && (
        <>
          {/* Tier comparison */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Tier Comparison
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {tierList.map((tier) => {
                const isSelected = tier.id === selectedTier;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleSelectTier(tier)}
                    className={`text-left rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40"
                        : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-gray-900 dark:text-white">
                        {tier.label}
                      </span>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">
                        {tier.confirmationTime}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-mono text-gray-900 dark:text-white">
                      {formatFeeValue(tier.totalStroops, tier.totalXlm, unit)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-gray-500 dark:text-gray-400">
                      {tier.deltaFromEconomyStroops === 0
                        ? "Lowest fee"
                        : `+${tier.deltaFromEconomyStroops} stroops vs Economy`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Fee breakdown */}
          <div
            aria-label="Fee breakdown"
            className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 space-y-1.5 text-xs"
          >
            <h4 className="font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
              Fee Breakdown
            </h4>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Base ledger fee (1st operation)</span>
              <span className="font-mono">{breakdown.baseFeeStroops} stroops</span>
            </div>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Additional operations ({Math.max(0, breakdown.operationCount - 1)})</span>
              <span className="font-mono">{breakdown.operationFeeStroops} stroops</span>
            </div>
            <div className="flex justify-between text-gray-600 dark:text-gray-300">
              <span>Priority / network surge premium</span>
              <span className="font-mono">{breakdown.tierPremiumStroops} stroops</span>
            </div>
            <div className="flex justify-between border-t border-gray-200 dark:border-gray-700 pt-1.5 font-semibold text-gray-900 dark:text-white">
              <span>Total estimated fee</span>
              <span className="font-mono">
                {formatFeeValue(breakdown.totalStroops, breakdown.totalXlm, unit)}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
