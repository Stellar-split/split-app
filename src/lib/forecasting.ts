export type ScenarioName = 'best' | 'base' | 'worst';

export interface ForecastPoint {
  period: number;
  value: number;
  lower: number;
  upper: number;
}

export interface ForecastModel {
  name: string;
  confidence: number;
  points: ForecastPoint[];
}

export interface ScenarioResult {
  scenario: ScenarioName;
  multiplier: number;
  points: ForecastPoint[];
  total: number;
}

export interface ForecastResult {
  model: ForecastModel;
  scenarios: ScenarioResult[];
  confidenceLevel: number;
}

const SCENARIO_MULTIPLIERS: Record<ScenarioName, number> = {
  best: 1.2,
  base: 1,
  worst: 0.8,
};

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function linearTrend(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = mean(values);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xMean) * (values[i] - yMean);
    den += (i - xMean) * (i - xMean);
  }
  return den === 0 ? 0 : num / den;
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) * (v - m), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function computeConfidence(history: number[]): number {
  if (history.length < 2) return 0.5;
  const m = mean(history);
  const sd = stdDev(history);
  if (m === 0) return 0.5;
  const cv = sd / Math.abs(m);
  const confidence = Math.max(0.5, Math.min(0.99, 1 - cv / 2));
  return Number(confidence.toFixed(2));
}

export function forecast(
  history: number[],
  periods: number,
  confidenceLevel = 0.95
): ForecastResult {
  const trend = linearTrend(history);
  const last = history.length > 0 ? history[history.length - 1] : 0;
  const sd = stdDev(history);
  const z = confidenceLevel >= 0.99 ? 2.576 : confidenceLevel >= 0.95 ? 1.96 : 1.645;
  const confidence = computeConfidence(history);

  const points: ForecastPoint[] = [];
  for (let i = 1; i <= periods; i++) {
    const value = last + trend * i;
    const margin = z * sd * Math.sqrt(i);
    points.push({
      period: i,
      value: Number(value.toFixed(2)),
      lower: Number((value - margin).toFixed(2)),
      upper: Number((value + margin).toFixed(2)),
    });
  }

  const model: ForecastModel = {
    name: 'linear-regression',
    confidence,
    points,
  };

  const scenarios: ScenarioResult[] = (Object.keys(SCENARIO_MULTIPLIERS) as ScenarioName[]).map(
    (scenario) => {
      const multiplier = SCENARIO_MULTIPLIERS[scenario];
      const scenarioPoints = points.map((p) => ({
        period: p.period,
        value: Number((p.value * multiplier).toFixed(2)),
        lower: Number((p.lower * multiplier).toFixed(2)),
        upper: Number((p.upper * multiplier).toFixed(2)),
      }));
      const total = Number(scenarioPoints.reduce((sum, p) => sum + p.value, 0).toFixed(2));
      return { scenario, multiplier, points: scenarioPoints, total };
    }
  );

  return { model, scenarios, confidenceLevel };
}
