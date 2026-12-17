import React, { useMemo, useState } from 'react';

export interface ForecastPoint {
  period: number;
  value: number;
  lower: number;
  upper: number;
}

export interface ForecastModel {
  name: string;
  description: string;
  project: (history: number[], periods: number, confidence: number) => ForecastPoint[];
}

export interface Scenario {
  name: string;
  growthMultiplier: number;
  description: string;
}

const CONFIDENCE_LEVELS = [0.8, 0.9, 0.95, 0.99];

const SCENARIOS: Scenario[] = [
  { name: 'Worst', growthMultiplier: 0.85, description: 'Conservative assumptions with reduced growth' },
  { name: 'Base', growthMultiplier: 1, description: 'Expected trend continuation' },
  { name: 'Best', growthMultiplier: 1.15, description: 'Optimistic assumptions with accelerated growth' },
];

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function zScoreForConfidence(confidence: number): number {
  if (confidence >= 0.99) return 2.576;
  if (confidence >= 0.95) return 1.96;
  if (confidence >= 0.9) return 1.645;
  return 1.282;
}

function linearRegression(history: number[]): { slope: number; intercept: number } {
  const n = history.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: history[0] };
  const xMean = (n - 1) / 2;
  const yMean = mean(history);
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (i - xMean) * (history[i] - yMean);
    denominator += Math.pow(i - xMean, 2);
  }
  const slope = denominator === 0 ? 0 : numerator / denominator;
  const intercept = yMean - slope * xMean;
  return { slope, intercept };
}

function buildForecast(
  history: number[],
  periods: number,
  confidence: number,
  projectValue: (index: number) => number,
  residualStdDev: number
): ForecastPoint[] {
  const z = zScoreForConfidence(confidence);
  const points: ForecastPoint[] = [];
  for (let i = 0; i < periods; i++) {
    const value = projectValue(i);
    const margin = z * residualStdDev * Math.sqrt(i + 1);
    points.push({
      period: history.length + i,
      value,
      lower: value - margin,
      upper: value + margin,
    });
  }
  return points;
}

function computeResidualStdDev(history: number[], predict: (index: number) => number): number {
  if (history.length < 2) return 0;
  const residuals = history.map((value, index) => value - predict(index));
  return standardDeviation(residuals);
}

export const FORECAST_MODELS: ForecastModel[] = [
  {
    name: 'Linear Trend',
    description: 'Fits a straight line to historical data and extrapolates.',
    project: (history, periods, confidence) => {
      const { slope, intercept } = linearRegression(history);
      const predict = (index: number) => intercept + slope * index;
      const residualStdDev = computeResidualStdDev(history, predict);
      return buildForecast(history, periods, confidence, (i) => predict(history.length + i), residualStdDev);
    },
  },
  {
    name: 'Moving Average',
    description: 'Projects using the average of recent historical values.',
    project: (history, periods, confidence) => {
      const windowSize = Math.min(3, history.length) || 1;
      const recent = history.slice(-windowSize);
      const avg = mean(recent);
      const residualStdDev = computeResidualStdDev(history, () => avg);
      return buildForecast(history, periods, confidence, () => avg, residualStdDev);
    },
  },
  {
    name: 'Exponential Smoothing',
    description: 'Weights recent observations more heavily for responsiveness.',
    project: (history, periods, confidence) => {
      const alpha = 0.5;
      let smoothed = history.length > 0 ? history[0] : 0;
      for (let i = 1; i < history.length; i++) {
        smoothed = alpha * history[i] + (1 - alpha) * smoothed;
      }
      const residualStdDev = computeResidualStdDev(history, () => smoothed);
      return buildForecast(history, periods, confidence, () => smoothed, residualStdDev);
    },
  },
];

export interface ForecastingProps {
  history?: number[];
  periods?: number;
}

const DEFAULT_HISTORY = [120, 135, 128, 150, 162, 158, 175, 190];

export const Forecasting: React.FC<ForecastingProps> = ({
  history = DEFAULT_HISTORY,
  periods = 6,
}) => {
  const [modelName, setModelName] = useState<string>(FORECAST_MODELS[0].name);
  const [confidence, setConfidence] = useState<number>(0.95);
  const [scenarioName, setScenarioName] = useState<string>('Base');

  const selectedModel = useMemo(
    () => FORECAST_MODELS.find((m) => m.name === modelName) ?? FORECAST_MODELS[0],
    [modelName]
  );

  const selectedScenario = useMemo(
    () => SCENARIOS.find((s) => s.name === scenarioName) ?? SCENARIOS[1],
    [scenarioName]
  );

  const scenarioHistory = useMemo(
    () => history.map((value, index) => value * Math.pow(selectedScenario.growthMultiplier, index / Math.max(history.length - 1, 1))),
    [history, selectedScenario]
  );

  const forecast = useMemo(
    () => selectedModel.project(scenarioHistory, periods, confidence),
    [selectedModel, scenarioHistory, periods, confidence]
  );

  const allValues = useMemo(
    () => [...scenarioHistory, ...forecast.flatMap((p) => [p.lower, p.upper, p.value])],
    [scenarioHistory, forecast]
  );

  const minValue = Math.min(...allValues);
  const maxValue = Math.max(...allValues);
  const range = maxValue - minValue || 1;

  const toY = (value: number) => 100 - ((value - minValue) / range) * 100;

  const chartWidth = 600;
  const chartHeight = 200;
  const totalPoints = scenarioHistory.length + forecast.length;
  const toX = (index: number) => (totalPoints <= 1 ? 0 : (index / (totalPoints - 1)) * chartWidth);

  const historyPath = scenarioHistory
    .map((value, index) => `${index === 0 ? 'M' : 'L'} ${toX(index).toFixed(1)} ${((toY(value) / 100) * chartHeight).toFixed(1)}`)
    .join(' ');

  const forecastPath = forecast
    .map((point, index) => {
      const x = toX(scenarioHistory.length + index);
      const y = (toY(point.value) / 100) * chartHeight;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const upperPath = forecast
    .map((point, index) => {
      const x = toX(scenarioHistory.length + index);
      const y = (toY(point.upper) / 100) * chartHeight;
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const lowerPath = forecast
    .slice()
    .reverse()
    .map((point, index) => {
      const originalIndex = forecast.length - 1 - index;
      const x = toX(scenarioHistory.length + originalIndex);
      const y = (toY(point.lower) / 100) * chartHeight;
      return `L ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const confidenceBandPath = forecast.length > 0 ? `${upperPath} ${lowerPath} Z` : '';

  return (
    <div className="forecasting" data-testid="forecasting">
      <h2>Forecasting &amp; Projections</h2>

      <div className="forecasting-controls">
        <label>
          Model
          <select
            aria-label="Forecast model"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
          >
            {FORECAST_MODELS.map((model) => (
              <option key={model.name} value={model.name}>
                {model.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Confidence Level
          <select
            aria-label="Confidence level"
            value={confidence}
            onChange={(e) => setConfidence(Number(e.target.value))}
          >
            {CONFIDENCE_LEVELS.map((level) => (
              <option key={level} value={level}>
                {Math.round(level * 100)}%
              </option>
            ))}
          </select>
        </label>

        <label>
          Scenario
          <select
            aria-label="Scenario"
            value={scenarioName}
            onChange={(e) => setScenarioName(e.target.value)}
          >
            {SCENARIOS.map((scenario) => (
              <option key={scenario.name} value={scenario.name}>
                {scenario.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="forecasting-description">
        {selectedModel.description} — {selectedScenario.description}
      </p>

      <div className="forecasting-chart">
        <svg
          role="img"
          aria-label="Forecast projection chart"
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          width="100%"
          height={chartHeight}
        >
          {confidenceBandPath && (
            <path
              d={confidenceBandPath}
              fill="rgba(59, 130, 246, 0.2)"
              stroke="none"
              data-testid="confidence-band"
            />
          )}
          <path d={historyPath} fill="none" stroke="#1f2937" strokeWidth={2} />
          <path
            d={forecastPath}
            fill="none"
            stroke="#3b82f6"
            strokeWidth={2}
            strokeDasharray="5 5"
            data-testid="forecast-line"
          />
        </svg>
      </div>

      <table className="forecasting-table">
        <thead>
          <tr>
            <th>Period</th>
            <th>Projected</th>
            <th>Lower ({Math.round(confidence * 100)}%)</th>
            <th>Upper ({Math.round(confidence * 100)}%)</th>
          </tr>
        </thead>
        <tbody>
          {forecast.map((point) => (
            <tr key={point.period}>
              <td>{point.period + 1}</td>
              <td>{point.value.toFixed(1)}</td>
              <td>{point.lower.toFixed(1)}</td>
              <td>{point.upper.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default Forecasting;
