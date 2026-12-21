/**
 * Payment gateways: gateway interface, registry, mock + generic HTTP gateway,
 * idempotent payment processing, error normalisation, webhook verification.
 * Self-contained; no network unless an HTTP gateway is given a real fetch.
 * Env var names (documented only): PAYMENT_GATEWAY_BASE_URL, PAYMENT_GATEWAY_API_KEY,
 * PAYMENT_WEBHOOK_SECRET.
 */
import { createHmac, timingSafeEqual } from "crypto";

export interface PaymentRequest {
  amount: number;
  currency: string;
  reference: string;
  idempotencyKey: string;
}
export interface PaymentResult {
  id: string;
  status: "succeeded" | "failed" | "pending";
  amount: number;
  currency: string;
}
export type GatewayErrorCode = "invalid_request" | "declined" | "network" | "unknown";
export class GatewayError extends Error {
  constructor(public code: GatewayErrorCode, message: string, public retryable = false) {
    super(message);
    this.name = "GatewayError";
  }
}
export interface PaymentGateway {
  name: string;
  charge(req: PaymentRequest): Promise<PaymentResult>;
}

export function normalizeGatewayError(err: unknown): GatewayError {
  if (err instanceof GatewayError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (/network|fetch|timeout|ECONN/i.test(msg)) return new GatewayError("network", msg, true);
  return new GatewayError("unknown", msg);
}

export class GatewayRegistry {
  private gateways = new Map<string, PaymentGateway>();
  register(g: PaymentGateway): void {
    this.gateways.set(g.name, g);
  }
  get(name: string): PaymentGateway {
    const g = this.gateways.get(name);
    if (!g) throw new GatewayError("invalid_request", `Unknown gateway: ${name}`);
    return g;
  }
  list(): string[] {
    return [...this.gateways.keys()];
  }
}

/** In-memory gateway for tests/dev. Amounts <= 0 are rejected; amount 13 is declined. */
export class MockGateway implements PaymentGateway {
  name = "mock";
  calls = 0;
  async charge(req: PaymentRequest): Promise<PaymentResult> {
    this.calls++;
    if (req.amount <= 0) throw new GatewayError("invalid_request", "Amount must be positive");
    if (req.amount === 13) throw new GatewayError("declined", "Card declined");
    return { id: `mock_${this.calls}`, status: "succeeded", amount: req.amount, currency: req.currency };
  }
}

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

/** Generic JSON-over-HTTP gateway; transport is injected. */
export class HttpGateway implements PaymentGateway {
  constructor(public name: string, private baseUrl: string, private apiKey: string, private fetchImpl: FetchLike) {}
  async charge(req: PaymentRequest): Promise<PaymentResult> {
    let res;
    try {
      res = await this.fetchImpl(`${this.baseUrl}/charges`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}`, "idempotency-key": req.idempotencyKey },
        body: JSON.stringify(req),
      });
    } catch (e) {
      throw normalizeGatewayError(e);
    }
    if (res.status >= 500) throw new GatewayError("network", `Gateway error ${res.status}`, true);
    if (res.status === 402) throw new GatewayError("declined", "Payment declined");
    if (!res.ok) throw new GatewayError("invalid_request", `Gateway rejected request (${res.status})`);
    return (await res.json()) as PaymentResult;
  }
}

/** Processes payments; repeated idempotency keys return the first result. */
export class PaymentProcessor {
  private cache = new Map<string, PaymentResult>();
  constructor(private registry: GatewayRegistry) {}
  async process(gatewayName: string, req: PaymentRequest): Promise<PaymentResult> {
    const cached = this.cache.get(req.idempotencyKey);
    if (cached) return cached;
    try {
      const result = await this.registry.get(gatewayName).charge(req);
      this.cache.set(req.idempotencyKey, result);
      return result;
    } catch (e) {
      throw normalizeGatewayError(e);
    }
  }
}

export function signWebhook(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}
export function verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
  const a = Buffer.from(signWebhook(payload, secret));
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
