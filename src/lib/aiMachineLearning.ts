/**
 * AI/ML layer for intelligent suggestions (issue #1288).
 *
 * Provides:
 *  - Recommendation engine (payment amounts, recipients, next actions)
 *  - Anomaly detection (reuses and extends src/lib/anomalyDetector.ts)
 *  - Predictive features (linear regression forecasting with confidence intervals)
 *  - Simple learning algorithms (feedback-weighted scoring)
 */

import {
  detectAnomalies,
  buildAnomalyReport,
  type Anomaly,
  type AnomalyReport,
  type AnomalySeverity,
} from './anomalyDetector';

/* -------------------------------------------------------------------------- */
/*                                   Types                                    */
/* -------------------------------------------------------------------------- */

export type Sensitivity = 'low' | 'medium' | 'high';

export interface InvoiceRecord {
  id: string;
  amount: number;
  recipient: string;
  createdAt: string | number | Date;
  paidAt?: string | number | Date | null;
  status?: 'paid' | 'pending' | 'overdue' | 'cancelled' | string;
}

export interface PaymentRecord {
  id?: string;
  amount: number;
  recipient: string;
  timestamp: string | number | Date;
  status?: string;
}

export interface Recommendation {
  type: 'amount' | 'recipient' | 'action';
  value: string | number;
  confidence: number;
  reason: string;
  score: number;
}

export interface RecommendationContext {
  invoices?: InvoiceRecord[];
  payments?: PaymentRecord[];
  recipient?: string;
  now?: string | number | Date;
}

export interface AnomalyDetectionOptions {
  sensitivity?: Sensitivity;
  zScoreThreshold?: number;
  minSamples?: number;
}

export interface ExtendedAnomaly extends Anomaly {
  sensitivity?: Sensitivity;
  zScore?: number;
}

export interface ExtendedAnomalyReport extends AnomalyReport {
  sensitivity: Sensitivity;
  zScoreThreshold: number;
  anomalies: ExtendedAnomaly[];
}

export interface ForecastPoint {
  index: number;
  value: number;
  lower: number;
  upper: number;
}

export interface ForecastResult {
  slope: number;
  intercept: number;
  rSquared: number;
  predictions: ForecastPoint[];
  confidence: number;
  trend: 'up' | 'down' | 'flat';
}

export interface FeedbackSignal {
  recommendationType: Recommendation['type'];
  value: string | number;
  accepted: boolean;
  weight?: number;
}

export interface LearningState {
  weights: Record<string, number>;
  history: FeedbackSignal[];
}

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

const toMillis = (value: string | number | Date): number => {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const mean = (values: number[]): number =>
  values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;

const stdDev = (values: number[], avg?: number): number => {
  if (values.length === 0) return 0;
  const m = avg ?? mean(values);
  const variance =
    values.reduce((sum, v) => sum + (v - m) ** 2, 0) / values.length;
  return Math.sqrt(variance);
};

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

const round = (value: number, decimals = 2): number => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

const SENSITIVITY_THRESHOLDS: Record<Sensitivity, number> = {
  low: 3.0,
  medium: 2.0,
  high: 1.5,
};

const SENSITIVITY_MIN_SAMPLES: Record<Sensitivity, number> = {
  low: 5,
  medium: 4,
  high: 3,
};

/* -------------------------------------------------------------------------- */
/*                            Recommendation engine                           */
/* -------------------------------------------------------------------------- */

export class RecommendationEngine {
  private learning: LearningState;

  constructor(learning?: LearningState) {
    this.learning = learning ?? { weights: {}, history: [] };
  }

  /** Suggest a payment amount based on historical invoice/payment amounts. */
  suggestAmount(context: RecommendationContext): Recommendation | null {
    const amounts = this.collectAmounts(context);
    if (amounts.length === 0) return null;

    const avg = mean(amounts);
    const sd = stdDev(amounts, avg);
    const recent = amounts.slice(-5);
    const recentAvg = mean(recent);

    // Blend overall average with recent trend for a smarter suggestion.
    const blended = amounts.length >= 3 ? avg * 0.6 + recentAvg * 0.4 : avg;
    const suggested = Math.max(0, round(blended));

    const consistency = avg > 0 ? clamp(1 - sd / avg) : 0;
    const confidence = clamp(0.5 + consistency * 0.5, 0.1, 0.99);
    const score = this.applyWeight('amount', confidence);

    return {
      type: 'amount',
      value: suggested,
      confidence: round(confidence, 3),
      score: round(score, 3),
      reason: `Based on ${amounts.length} historical amount(s) averaging ${round(avg)}`,
    };
  }

  /** Suggest the most likely recipient based on frequency and recency. */
  suggestRecipient(context: RecommendationContext): Recommendation | null {
    const entries = this.collectRecipients(context);
    if (entries.length === 0) return null;

    const now = toMillis(context.now ?? Date.now());
    const stats = new Map<string, { count: number; lastSeen: number; total: number }>();

    for (const entry of entries) {
      const current = stats.get(entry.recipient) ?? {
        count: 0,
        lastSeen: 0,
        total: 0,
      };
      current.count += 1;
      current.total += entry.amount;
      current.lastSeen = Math.max(current.lastSeen, entry.timestamp);
      stats.set(entry.recipient, current);
    }

    let best: { recipient: string; score: number; count: number } | null = null;
    const maxCount = Math.max(...Array.from(stats.values()).map((s) => s.count));

    for (const [recipient, s] of stats.entries()) {
      const frequency = maxCount > 0 ? s.count / maxCount : 0;
      const ageDays = Math.max(0, (now - s.lastSeen) / (1000 * 60 * 60 * 24));
      const recency = 1 / (1 + ageDays / 30);
      const raw = frequency * 0.7 + recency * 0.3;
      const score = this.applyWeight('recipient', raw);
      if (!best || score > best.score) {
        best = { recipient, score, count: s.count };
      }
    }

    if (!best) return null;

    return {
      type: 'recipient',
      value: best.recipient,
      confidence: round(clamp(best.score), 3),
      score: round(best.score, 3),
      reason: `Most frequent recipient (${best.count} occurrence(s))`,
    };
  }

  /** Suggest the next action based on invoice state. */
  suggestNextAction(context: RecommendationContext): Recommendation | null {
    const invoices = context.invoices ?? [];
    if (invoices.length === 0) return null;

    const now = toMillis(context.now ?? Date.now());
    const overdue = invoices.filter((inv) => {
      if (inv.status === 'overdue') return true;
      if (inv.paidAt) return false;
      const ageDays = (now - toMillis(inv.createdAt)) / (1000 * 60 * 60 * 24);
      return ageDays > 30;
    });

    const pending = invoices.filter(
      (inv) => !inv.paidAt && inv.status !== 'cancelled' && inv.status !== 'overdue',
    );

    let action: string;
    let confidence: number;
    let reason: string;

    if (overdue.length > 0) {
      action = 'send_reminder';
      confidence = clamp(0.6 + overdue.length / invoices.length * 0.4);
      reason = `${overdue.length} overdue invoice(s) require follow-up`;
    } else if (pending.length > 0) {
      action = 'review_pending';
      confidence = clamp(0.5 + pending.length / invoices.length * 0.3);
      reason = `${pending.length} pending invoice(s) awaiting payment`;
    } else {
      action = 'create_invoice';
      confidence = 0.7;
      reason = 'All invoices settled; consider creating a new invoice';
    }

    const score = this.applyWeight('action', confidence);
    return {
      type: 'action',
      value: action,
      confidence: round(confidence, 3),
      score: round(score, 3),
      reason,
    };
  }

  /** Return all recommendations sorted by score (highest first). */
  recommend(context: RecommendationContext): Recommendation[] {
    const results: Recommendation[] = [];
    const amount = this.suggestAmount(context);
    const recipient = this.suggestRecipient(context);
    const action = this.suggestNextAction(context);
    if (amount) results.push(amount);
    if (recipient) results.push(recipient);
    if (action) results.push(action);
    return results.sort((a, b) => b.score - a.score);
  }

  /** Record accept/reject feedback and adjust weights. */
  recordFeedback(signal: FeedbackSignal): LearningState {
    const key = this.weightKey(signal.recommendationType, signal.value);
    const current = this.learning.weights[key] ?? 1;
    const delta = (signal.accepted ? 1 : -1) * (signal.weight ?? 0.1);
    this.learning.weights[key] = clamp(current + delta, 0.1, 2);
    this.learning.history.push(signal);
    return this.learning;
  }

  getLearningState(): LearningState {
    return this.learning;
  }

  private applyWeight(type: Recommendation['type'], base: number): number {
    const typeWeight = this.learning.weights[type] ?? 1;
    return clamp(base * typeWeight, 0, 1);
  }

  private weightKey(type: Recommendation['type'], value: string | number): string {
    return `${type}:${value}`;
  }

  private collectAmounts(context: RecommendationContext): number[] {
    const amounts: number[] = [];
    for (const inv of context.invoices ?? []) {
      if (typeof inv.amount === 'number' && inv.amount > 0) amounts.push(inv.amount);
    }
    for (const pay of context.payments ?? []) {
      if (typeof pay.amount === 'number' && pay.amount > 0) amounts.push(pay.amount);
    }
    return amounts;
  }

  private collectRecipients(
    context: RecommendationContext,
  ): Array<{ recipient: string; amount: number; timestamp: number }> {
    const entries: Array<{ recipient: string; amount: number; timestamp: number }> = [];
    for (const inv of context.invoices ?? []) {
      if (inv.recipient) {
        entries.push({
          recipient: inv.recipient,
          amount: inv.amount ?? 0,
          timestamp: toMillis(inv.createdAt),
        });
      }
    }
    for (const pay of context.payments ?? []) {
      if (pay.recipient) {
        entries.push({
          recipient: pay.recipient,
          amount: pay.amount ?? 0,
          timestamp: toMillis(pay.timestamp),
        });
      }
    }
    return entries;
  }
}

/* -------------------------------------------------------------------------- */
/*                             Anomaly detection                              */
/* -------------------------------------------------------------------------- */

/**
 * Detect anomalies in a numeric series, reusing detectAnomalies from
 * src/lib/anomalyDetector.ts and extending it with sensitivity levels and
 * configurable Z-score thresholds.
 */
export function detectAnomaliesWithSensitivity(
  values: number[],
  options: AnomalyDetectionOptions = {},
): ExtendedAnomaly[] {
  const sensitivity = options.sensitivity ?? 'medium';
  const zScoreThreshold =
    options.zScoreThreshold ?? SENSITIVITY_THRESHOLDS[sensitivity];
  const minSamples = options.minSamples ?? SENSITIVITY_MIN_SAMPLES[sensitivity];

  if (values.length < minSamples) return [];

  const avg = mean(values);
  const sd = stdDev(values, avg);

  const baseAnomalies: Anomaly[] =
    sd > 0 ? detectAnomalies(values) : [];

  const anomalies: ExtendedAnomaly[] = [];
  const seen = new Set<number>();

  for (const anomaly of baseAnomalies) {
    const index = (anomaly as Anomaly & { index?: number }).index;
    const zScore =
      typeof index === 'number' && sd > 0
        ? Math.abs((values[index] - avg) / sd)
        : undefined;

    if (zScore !== undefined && zScore < zScoreThreshold) continue;

    anomalies.push({
      ...anomaly,
      sensitivity,
      zScore: zScore !== undefined ? round(zScore, 3) : undefined,
    });
    if (typeof index === 'number') seen.add(index);
  }

  // Fallback: if the base detector returned nothing, apply Z-score directly.
  if (anomalies.length === 0 && sd > 0) {
    values.forEach((value, index) => {
      if (seen.has(index)) return;
      const zScore = Math.abs((value - avg) / sd);
      if (zScore >= zScoreThreshold) {
        anomalies.push({
          index,
          value,
          severity: severityFromZScore(zScore),
          message: `Value ${round(value)} deviates by ${round(zScore)} standard deviations`,
          sensitivity,
          zScore: round(zScore, 3),
        } as ExtendedAnomaly);
      }
    });
  }

  return anomalies;
}

function severityFromZScore(zScore: number): AnomalySeverity {
  if (zScore >= 3.5) return 'high';
  if (zScore >= 2.5) return 'medium';
  return 'low';
}

/**
 * Build an extended anomaly report, reusing buildAnomalyReport from
 * src/lib/anomalyDetector.ts.
 */
export function buildExtendedAnomalyReport(
  values: number[],
  options: AnomalyDetectionOptions = {},
): ExtendedAnomalyReport {
  const sensitivity = options.sensitivity ?? 'medium';
  const zScoreThreshold =
    options.zScoreThreshold ?? SENSITIVITY_THRESHOLDS[sensitivity];

  const anomalies = detectAnomaliesWithSensitivity(values, options);
  const baseReport = buildAnomalyReport(values);

  return {
    ...baseReport,
    sensitivity,
    zScoreThreshold,
    anomalies,
  };
}

/* -------------------------------------------------------------------------- */
/*                            Predictive features                             */
/* -------------------------------------------------------------------------- */

/**
 * Simple linear regression over a numeric series.
 * Returns slope, intercept, and R-squared.
 */
export function linearRegression(values: number[]): {
  slope: number;
  intercept: number;
  rSquared: number;
} {
  const n = values.length;
  if (n < 2) {
    return { slope: 0, intercept: n === 1 ? values[0] : 0, rSquared: 0 };
  }

  const xs = values.map((_, i) => i);
  const xMean = mean(xs);
  const yMean = mean(values);

  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (xs[i] - xMean) * (values[i] - yMean);
    denominator += (xs[i] - xMean) ** 2;
  }

  const slope = denominator === 0 ? 0 : numerator / denominator;
  const intercept = yMean - slope * xMean;

  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * xs[i] + intercept;
    ssRes += (values[i] - predicted) ** 2;
    ssTot += (values[i] - yMean) ** 2;
  }

  const rSquared = ssTot === 0 ? 1 : clamp(1 - ssRes / ssTot);

  return { slope, intercept, rSquared };
}

/**
 * Forecast future values using linear regression with confidence intervals.
 */
export function forecast(
  history: number[],
  periods = 3,
  confidenceLevel = 0.95,
): ForecastResult {
  if (history.length === 0) {
    return {
      slope: 0,
      intercept: 0,
      rSquared: 0,
      predictions: [],
      confidence: 0,
      trend: 'flat',
    };
  }

  const { slope, intercept, rSquared } = linearRegression(history);
  const n = history.length;

  // Residual standard error for confidence intervals.
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * i + intercept;
    ssRes += (history[i] - predicted) ** 2;
  }
  const residualStd = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;

  // Approximate z-value for common confidence levels.
  const z = confidenceLevel >= 0.99 ? 2.576 : confidenceLevel >= 0.95 ? 1.96 : 1.645;

  const predictions: ForecastPoint[] = [];
  for (let i = 0; i < periods; i++) {
    const index = n + i;
    const value = slope * index + intercept;
    const margin = z * residualStd * Math.sqrt(1 + 1 / n);
    predictions.push({
      index,
      value: round(value),
      lower: round(value - margin),
      upper: round(value + margin),
    });
  }

  const trend = slope > 0.01 ? 'up' : slope < -0.01 ? 'down' : 'flat';

  return {
    slope: round(slope, 4),
    intercept: round(intercept, 4),
    rSquared: round(rSquared, 4),
    predictions,
    confidence: round(clamp(rSquared), 3),
    trend,
  };
}

/**
 * Forecast future funding/collection totals from invoice or payment history.
 */
export function forecastFunding(
  records: Array<{ amount: number; timestamp: string | number | Date }>,
  periods = 3,
): ForecastResult {
  const sorted = [...records].sort(
    (a, b) => toMillis(a.timestamp) - toMillis(b.timestamp),
  );
  const series = sorted.map((r) => r.amount);
  return forecast(series, periods);
}

/* -------------------------------------------------------------------------- */
/*                           Learning algorithms                              */
/* -------------------------------------------------------------------------- */

/**
 * Feedback-weighted scoring: adjusts recommendation weights from
 * accept/reject signals.
 */
export class FeedbackLearner {
  private state: LearningState = { weights: {}, history: [] };

  record(signal: FeedbackSignal): LearningState {
    const key = `${signal.recommendationType}:${signal.value}`;
    const current = this.state.weights[key] ?? 1;
    const delta = (signal.accepted ? 1 : -1) * (signal.weight ?? 0.1);
    this.state.weights[key] = clamp(current + delta, 0.1, 2);
    this.state.history.push(signal);
    return this.state;
  }

  /** Score a candidate using learned weights. */
  score(type: Recommendation['type'], value: string | number, base: number): number {
    const key = `${type}:${value}`;
    const weight = this.state.weights[key] ?? this.state.weights[type] ?? 1;
    return clamp(base * weight);
  }

  /** Acceptance rate for a given recommendation type. */
  acceptanceRate(type: Recommendation['type']): number {
    const relevant = this.state.history.filter(
      (s) => s.recommendationType === type,
    );
    if (relevant.length === 0) return 0;
    const accepted = relevant.filter((s) => s.accepted).length;
    return round(accepted / relevant.length, 3);
  }

  getState(): LearningState {
    return this.state;
  }
}

/* -------------------------------------------------------------------------- */
/*                              Unified AI layer                              */
/* -------------------------------------------------------------------------- */

export class AIMachineLearning {
  readonly recommendations: RecommendationEngine;
  readonly learner: FeedbackLearner;

  constructor(learning?: LearningState) {
    this.learner = new FeedbackLearner();
    this.recommendations = new RecommendationEngine(learning);
  }

  recommend(context: RecommendationContext): Recommendation[] {
    return this.recommendations.recommend(context);
  }

  detectAnomalies(
    values: number[],
    options?: AnomalyDetectionOptions,
  ): ExtendedAnomaly[] {
    return detectAnomaliesWithSensitivity(values, options);
  }

  anomalyReport(
    values: number[],
    options?: AnomalyDetectionOptions,
  ): ExtendedAnomalyReport {
    return buildExtendedAnomalyReport(values, options);
  }

  forecast(history: number[], periods?: number): ForecastResult {
    return forecast(history, periods);
  }

  recordFeedback(signal: FeedbackSignal): LearningState {
    return this.learner.record(signal);
  }
}

export default AIMachineLearning;