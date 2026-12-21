/**
 * In-memory webhook system: registration, signed delivery, retry with backoff, delivery log.
 * Transport (fetch), sleep and clock are injectable. No env vars are read here.
 */
import { createHmac } from 'crypto';

export interface WebhookRegistration { id: string; url: string; secret: string; events: string[] }
export interface DeliveryLogEntry { webhookId: string; event: string; attempts: number; ok: boolean; status?: number; error?: string }
export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number }>;

export interface WebhookOptions {
  fetchImpl: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
  baseDelayMs?: number;
}

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?$)/i;

/** Validates a webhook URL: https only, no loopback/private hosts. */
export function validateWebhookUrl(raw: string): void {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error('Invalid webhook URL'); }
  if (u.protocol !== 'https:') throw new Error('Webhook URL must use https');
  if (PRIVATE_HOST.test(u.hostname)) throw new Error('Webhook URL host is not allowed');
}

/** HMAC-SHA256 hex signature of a payload. */
export function signPayload(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

export class WebhookService {
  private hooks = new Map<string, WebhookRegistration>();
  private log: DeliveryLogEntry[] = [];
  private seq = 0;
  private sleep: (ms: number) => Promise<void>;
  private maxAttempts: number;
  private baseDelayMs: number;

  constructor(private opts: WebhookOptions) {
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.maxAttempts = opts.maxAttempts ?? 3;
    this.baseDelayMs = opts.baseDelayMs ?? 500;
  }

  register(url: string, secret: string, events: string[]): WebhookRegistration {
    validateWebhookUrl(url);
    if (!secret) throw new Error('Secret is required');
    const hook = { id: `wh_${++this.seq}`, url, secret, events };
    this.hooks.set(hook.id, hook);
    return hook;
  }

  unregister(id: string): boolean { return this.hooks.delete(id); }
  list(): WebhookRegistration[] { return [...this.hooks.values()]; }
  getLog(): DeliveryLogEntry[] { return [...this.log]; }

  /** Delivers an event to every matching webhook; never throws on delivery failure. */
  async dispatch(event: string, payload: unknown): Promise<DeliveryLogEntry[]> {
    const body = JSON.stringify({ event, data: payload });
    const out: DeliveryLogEntry[] = [];
    for (const hook of this.hooks.values()) {
      if (!hook.events.includes(event) && !hook.events.includes('*')) continue;
      out.push(await this.deliver(hook, event, body));
    }
    return out;
  }

  private async deliver(hook: WebhookRegistration, event: string, body: string): Promise<DeliveryLogEntry> {
    const headers = {
      'Content-Type': 'application/json',
      'X-Webhook-Event': event,
      'X-Webhook-Signature': `sha256=${signPayload(hook.secret, body)}`,
    };
    const entry: DeliveryLogEntry = { webhookId: hook.id, event, attempts: 0, ok: false };
    for (let i = 0; i < this.maxAttempts; i++) {
      entry.attempts++;
      try {
        const res = await this.opts.fetchImpl(hook.url, { method: 'POST', headers, body });
        entry.status = res.status;
        if (res.ok) { entry.ok = true; delete entry.error; break; }
        entry.error = `HTTP ${res.status}`;
      } catch (e) {
        entry.error = e instanceof Error ? e.message : String(e);
      }
      if (i < this.maxAttempts - 1) await this.sleep(this.baseDelayMs * 2 ** i);
    }
    this.log.push(entry);
    return entry;
  }
}
