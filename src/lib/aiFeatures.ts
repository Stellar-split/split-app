// src/lib/aiFeatures.ts

export type ModelId = 'invoice' | 'payment' | 'recommendation';

export interface ModelWeights {
  bias: number;
  features: Record<string, number>;
}

export interface ModelState {
  id: ModelId;
  version: string;
  loaded: boolean;
  weights: ModelWeights;
}

export interface LoadingState {
  status: 'idle' | 'loading' | 'loaded' | 'error';
  error?: string;
}

export interface InvoicePredictionInput {
  amount: number;
  daysOverdue?: number;
  customerHistory?: number;
  invoiceAge?: number;
}

export interface PaymentPredictionInput {
  amount: number;
  dueInDays?: number;
  customerReliability?: number;
  paymentHistory?: number;
}

export interface PredictionResult {
  model: ModelId;
  score: number;
  label: string;
  confidence: number;
  metadata: Record<string, unknown>;
}

export interface RecommendationInput {
  userId?: string;
  context?: Record<string, unknown>;
  limit?: number;
  candidates?: RecommendationCandidate[];
}

export interface RecommendationCandidate {
  id: string;
  title?: string;
  score?: number;
  features?: Record<string, number>;
  tags?: string[];
}

export interface Recommendation {
  id: string;
  title: string;
  score: number;
  reason: string;
  rank: number;
}

export interface FeedbackInput {
  model: ModelId;
  predictionId?: string;
  input?: Record<string, unknown>;
  actual?: number | string | boolean;
  predicted?: number | string | boolean;
  rating?: number;
  correct?: boolean;
  features?: Record<string, number>;
}

export interface FeedbackResult {
  accepted: boolean;
  model: ModelId;
  weightDelta: number;
  updatedWeights: ModelWeights;
}

const MODEL_VERSION = '1.0.0';

const DEFAULT_WEIGHTS: Record<ModelId, ModelWeights> = {
  invoice: {
    bias: 0.1,
    features: {
      amount: 0.0005,
      daysOverdue: 0.08,
      customerHistory: -0.05,
      invoiceAge: 0.03,
    },
  },
  payment: {
    bias: 0.2,
    features: {
      amount: 0.0004,
      dueInDays: -0.02,
      customerReliability: 0.6,
      paymentHistory: 0.25,
    },
  },
  recommendation: {
    bias: 0.05,
    features: {
      score: 0.7,
      relevance: 0.3,
      recency: 0.2,
    },
  },
};

const models: Record<ModelId, ModelState> = {
  invoice: {
    id: 'invoice',
    version: MODEL_VERSION,
    loaded: false,
    weights: cloneWeights(DEFAULT_WEIGHTS.invoice),
  },
  payment: {
    id: 'payment',
    version: MODEL_VERSION,
    loaded: false,
    weights: cloneWeights(DEFAULT_WEIGHTS.payment),
  },
  recommendation: {
    id: 'recommendation',
    version: MODEL_VERSION,
    loaded: false,
    weights: cloneWeights(DEFAULT_WEIGHTS.recommendation),
  },
};

let loadingState: LoadingState = { status: 'idle' };
let loadPromise: Promise<ModelState[]> | null = null;
let loadShouldFail = false;
const feedbackLog: FeedbackInput[] = [];

function cloneWeights(weights: ModelWeights): ModelWeights {
  return {
    bias: weights.bias,
    features: { ...weights.features },
  };
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function sigmoid(value: number): number {
  return 1 / (1 + Math.exp(-value));
}

function round(value: number, precision = 4): number {
  const factor = Math.pow(10, precision);
  return Math.round(value * factor) / factor;
}

function ensureLoaded(model: ModelId): ModelState {
  const state = models[model];
  if (!state.loaded) {
    throw new Error(
      `Model "${model}" is not loaded. Call loadModels() before using it.`
    );
  }
  return state;
}

export function getLoadingState(): LoadingState {
  return { ...loadingState };
}

export function isModelLoaded(model: ModelId): boolean {
  return Boolean(models[model]?.loaded);
}

export function getModelState(model: ModelId): ModelState {
  const state = models[model];
  return {
    id: state.id,
    version: state.version,
    loaded: state.loaded,
    weights: cloneWeights(state.weights),
  };
}

export function setModelLoadFailure(shouldFail: boolean): void {
  loadShouldFail = shouldFail;
}

export function resetModels(): void {
  (Object.keys(models) as ModelId[]).forEach((id) => {
    models[id].loaded = false;
    models[id].weights = cloneWeights(DEFAULT_WEIGHTS[id]);
  });
  loadingState = { status: 'idle' };
  loadPromise = null;
  loadShouldFail = false;
  feedbackLog.length = 0;
}

export async function loadModels(): Promise<ModelState[]> {
  if (loadingState.status === 'loaded') {
    return (Object.keys(models) as ModelId[]).map((id) => getModelState(id));
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadingState = { status: 'loading' };

  loadPromise = new Promise<ModelState[]>((resolve, reject) => {
    Promise.resolve().then(() => {
      if (loadShouldFail) {
        loadingState = {
          status: 'error',
          error: 'Failed to load AI models',
        };
        loadPromise = null;
        reject(new Error('Failed to load AI models'));
        return;
      }

      (Object.keys(models) as ModelId[]).forEach((id) => {
        models[id].loaded = true;
      });

      loadingState = { status: 'loaded' };
      resolve((Object.keys(models) as ModelId[]).map((id) => getModelState(id)));
    });
  });

  return loadPromise;
}

function scoreInvoice(input: InvoicePredictionInput): PredictionResult {
  const state = ensureLoaded('invoice');
  const { bias, features } = state.weights;

  const amount = Number(input.amount) || 0;
  const daysOverdue = Number(input.daysOverdue) || 0;
  const customerHistory = Number(input.customerHistory) || 0;
  const invoiceAge = Number(input.invoiceAge) || 0;

  const linear =
    bias +
    amount * features.amount +
    daysOverdue * features.daysOverdue +
    customerHistory * features.customerHistory +
    invoiceAge * features.invoiceAge;

  const probability = clamp(sigmoid(linear), 0, 1);
  const score = round(probability, 4);

  let label = 'low-risk';
  if (score >= 0.75) {
    label = 'high-risk';
  } else if (score >= 0.45) {
    label = 'medium-risk';
  }

  return {
    model: 'invoice',
    score,
    label,
    confidence: round(clamp(Math.abs(score - 0.5) * 2, 0, 1), 4),
    metadata: {
      amount,
      daysOverdue,
      customerHistory,
      invoiceAge,
      version: state.version,
    },
  };
}

function scorePayment(input: PaymentPredictionInput): PredictionResult {
  const state = ensureLoaded('payment');
  const { bias, features } = state.weights;

  const amount = Number(input.amount) || 0;
  const dueInDays = Number(input.dueInDays) || 0;
  const customerReliability = Number(input.customerReliability) || 0;
  const paymentHistory = Number(input.paymentHistory) || 0;

  const linear =
    bias +
    amount * features.amount +
    dueInDays * features.dueInDays +
    customerReliability * features.customerReliability +
    paymentHistory * features.paymentHistory;

  const probability = clamp(sigmoid(linear), 0, 1);
  const score = round(probability, 4);

  let label = 'unlikely';
  if (score >= 0.7) {
    label = 'likely';
  } else if (score >= 0.4) {
    label = 'uncertain';
  }

  return {
    model: 'payment',
    score,
    label,
    confidence: round(clamp(Math.abs(score - 0.5) * 2, 0, 1), 4),
    metadata: {
      amount,
      dueInDays,
      customerReliability,
      paymentHistory,
      version: state.version,
    },
  };
}

export function predict(
  model: 'invoice',
  input: InvoicePredictionInput
): PredictionResult;
export function predict(
  model: 'payment',
  input: PaymentPredictionInput
): PredictionResult;
export function predict(
  model: ModelId,
  input: InvoicePredictionInput | PaymentPredictionInput
): PredictionResult {
  if (model === 'invoice') {
    return scoreInvoice(input as InvoicePredictionInput);
  }
  if (model === 'payment') {
    return scorePayment(input as PaymentPredictionInput);
  }
  throw new Error(`Unsupported prediction model: ${model}`);
}

function scoreCandidate(
  candidate: RecommendationCandidate,
  weights: ModelWeights,
  index: number
): number {
  const features = candidate.features || {};
  let linear = weights.bias;

  Object.keys(weights.features).forEach((key) => {
    const value = Number(features[key]);
    if (!Number.isNaN(value)) {
      linear += value * weights.features[key];
    }
  });

  if (typeof candidate.score === 'number') {
    linear += candidate.score * weights.features.score;
  }

  // Deterministic tie-breaker based on position to avoid unstable ordering.
  linear -= index * 0.0001;

  return round(clamp(linear, 0, 1), 4);
}

export function recommend(input: RecommendationInput = {}): Recommendation[] {
  const state = ensureLoaded('recommendation');
  const limit = Math.max(1, Number(input.limit) || 5);

  const candidates: RecommendationCandidate[] =
    input.candidates && input.candidates.length > 0
      ? input.candidates
      : [
          { id: 'rec-1', title: 'Review overdue invoices', score: 0.9 },
          { id: 'rec-2', title: 'Follow up on pending payments', score: 0.75 },
          { id: 'rec-3', title: 'Update customer records', score: 0.6 },
        ];

  const scored = candidates.map((candidate, index) => {
    const score = scoreCandidate(candidate, state.weights, index);
    return {
      id: candidate.id,
      title: candidate.title || candidate.id,
      score,
      reason: `Relevance score ${score.toFixed(2)} based on model ${state.version}`,
      rank: 0,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.id.localeCompare(b.id);
  });

  return scored.slice(0, limit).map((item, index) => ({
    ...item,
    rank: index + 1,
  }));
}

export function recordFeedback(input: FeedbackInput): FeedbackResult {
  const state = models[input.model];
  if (!state) {
    throw new Error(`Unknown model: ${input.model}`);
  }

  feedbackLog.push({ ...input });

  let signal = 0;
  if (typeof input.correct === 'boolean') {
    signal = input.correct ? 1 : -1;
  } else if (typeof input.rating === 'number') {
    signal = clamp((input.rating - 3) / 2, -1, 1);
  } else if (
    typeof input.actual === 'number' &&
    typeof input.predicted === 'number'
  ) {
    signal = clamp(input.predicted - input.actual, -1, 1);
  } else if (
    typeof input.actual === 'boolean' &&
    typeof input.predicted === 'boolean'
  ) {
    signal = input.actual === input.predicted ? 1 : -1;
  }

  const learningRate = 0.05;
  const weightDelta = round(signal * learningRate, 4);

  state.weights.bias = round(state.weights.bias + weightDelta, 4);

  if (input.features) {
    Object.keys(input.features).forEach((key) => {
      const featureValue = Number(input.features?.[key]) || 0;
      const current = state.weights.features[key] ?? 0;
      state.weights.features[key] = round(
        current + weightDelta * featureValue,
        4
      );
    });
  }

  return {
    accepted: true,
    model: input.model,
    weightDelta,
    updatedWeights: cloneWeights(state.weights),
  };
}

export function getFeedbackLog(): FeedbackInput[] {
  return feedbackLog.map((entry) => ({ ...entry }));
}

export const aiFeatures = {
  loadModels,
  predict,
  recommend,
  recordFeedback,
  getLoadingState,
  isModelLoaded,
  getModelState,
  getFeedbackLog,
  resetModels,
  setModelLoadFailure,
};

export default aiFeatures;