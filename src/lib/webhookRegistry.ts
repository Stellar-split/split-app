/**
 * Webhook endpoints: registration with event subscriptions, fan-out delivery
 * through the existing retrying queue (`webhookDeliveryQueue`), and tools for
 * testing an endpoint and verifying signatures on the receiving side.
 *
 * Every delivery is an envelope `{ id, type, createdAt, data }` signed with
 * the endpoint's secret (`X-Webhook-Signature`, HMAC-SHA256 of the body).
 */

import { enqueue as queueDelivery, processQueue } from "./webhookDeliveryQueue";
import { WEBHOOK_SCHEMAS } from "./webhookSchemas";
import { computeWebhookSignature } from "./webhookSignature";

export const WEBHOOK_EVENTS = WEBHOOK_SCHEMAS.map((s) => s.eventType);
/** Subscribes an endpoint to every event. */
export const ALL_EVENTS = "*";

export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  secret: string;
  active: boolean;
  description?: string;
  createdAt: number;
}

export interface WebhookEnvelope {
  id: string;
  type: string;
  createdAt: string;
  test?: boolean;
  data: Record<string, unknown>;
}

const ENDPOINTS_KEY = "stellarsplit_webhook_endpoints";

export interface RegistryDeps {
  storage?: Pick<Storage, "getItem" | "setItem">;
  now?: () => number;
  randomBytes?: (n: number) => Uint8Array;
  enqueue?: typeof queueDelivery;
  process?: () => Promise<void>;
}

function defaultRandomBytes(n: number): Uint8Array {
  const bytes = new Uint8Array(n);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Problems with an endpoint URL: must be https, except http on localhost for development. */
export function validateEndpointUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "Enter a valid URL.";
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol === "https:") return null;
  if (parsed.protocol === "http:" && local) return null;
  return "Webhook URLs must use https (http is allowed only for localhost).";
}

/** Constant-time comparison, so response timing does not leak how much of a signature matched. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** For receivers: whether `signature` is the HMAC-SHA256 of `body` under `secret`. */
export async function verifyWebhookSignature(secret: string, body: string, signature: string | null | undefined): Promise<boolean> {
  if (!signature) return false;
  return safeEqual(await computeWebhookSignature(secret, body), signature.trim().toLowerCase());
}

export function createWebhookRegistry(deps: RegistryDeps = {}) {
  const storage = deps.storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
  const now = deps.now ?? (() => Date.now());
  const randomBytes = deps.randomBytes ?? defaultRandomBytes;
  const enqueue = deps.enqueue ?? queueDelivery;
  const process = deps.process ?? processQueue;

  const read = (): WebhookEndpoint[] => {
    try {
      return JSON.parse(storage?.getItem(ENDPOINTS_KEY) ?? "[]");
    } catch {
      return [];
    }
  };
  const write = (endpoints: WebhookEndpoint[]) => storage?.setItem(ENDPOINTS_KEY, JSON.stringify(endpoints));

  function validateEvents(events: string[]): string | null {
    if (events.length === 0) return "Choose at least one event.";
    const unknown = events.filter((e) => e !== ALL_EVENTS && !WEBHOOK_EVENTS.includes(e));
    return unknown.length ? `Unknown event: ${unknown.join(", ")}` : null;
  }

  function register(input: { url: string; events: string[]; description?: string }): WebhookEndpoint {
    const problem = validateEndpointUrl(input.url) ?? validateEvents(input.events);
    if (problem) throw new Error(problem);
    const endpoints = read();
    if (endpoints.some((e) => e.url === input.url)) throw new Error("This URL is already registered.");
    const endpoint: WebhookEndpoint = {
      id: `we_${hex(randomBytes(8))}`,
      url: input.url,
      events: [...new Set(input.events)],
      secret: `whsec_${hex(randomBytes(24))}`,
      active: true,
      ...(input.description ? { description: input.description } : {}),
      createdAt: now(),
    };
    write([...endpoints, endpoint]);
    return endpoint;
  }

  function update(id: string, patch: Partial<Pick<WebhookEndpoint, "url" | "events" | "active" | "description">>): WebhookEndpoint {
    const endpoints = read();
    const index = endpoints.findIndex((e) => e.id === id);
    if (index === -1) throw new Error("Webhook not found.");
    const problem = (patch.url !== undefined && validateEndpointUrl(patch.url)) || (patch.events && validateEvents(patch.events));
    if (problem) throw new Error(problem);
    endpoints[index] = { ...endpoints[index], ...patch };
    write(endpoints);
    return endpoints[index];
  }

  function remove(id: string): boolean {
    const endpoints = read();
    const next = endpoints.filter((e) => e.id !== id);
    write(next);
    return next.length !== endpoints.length;
  }

  /** Issues a new secret; deliveries from now on are signed with it. */
  function rotateSecret(id: string): WebhookEndpoint {
    const endpoints = read();
    const endpoint = endpoints.find((e) => e.id === id);
    if (!endpoint) throw new Error("Webhook not found.");
    endpoint.secret = `whsec_${hex(randomBytes(24))}`;
    write(endpoints);
    return endpoint;
  }

  const subscribed = (endpoint: WebhookEndpoint, type: string) =>
    endpoint.active && (endpoint.events.includes(ALL_EVENTS) || endpoint.events.includes(type));

  function envelope(type: string, data: Record<string, unknown>, test = false): WebhookEnvelope {
    return { id: `evt_${hex(randomBytes(8))}`, type, createdAt: new Date(now()).toISOString(), ...(test ? { test } : {}), data };
  }

  /**
   * Queues `type` for every active endpoint subscribed to it and starts
   * delivery. Failed deliveries are retried by the queue with backoff, then
   * dead-lettered. Returns the event and the endpoints it was queued for.
   */
  async function dispatch(type: string, data: Record<string, unknown>) {
    const event = envelope(type, data);
    const targets = read().filter((e) => subscribed(e, type));
    for (const endpoint of targets) enqueue(event as unknown as Record<string, unknown>, endpoint.url, endpoint.secret);
    if (targets.length) await process();
    return { event, endpoints: targets.map((e) => e.id) };
  }

  /**
   * Testing tool: sends a sample event (from the documented schema example)
   * to one endpoint only, marked `test: true`, even if the endpoint is paused.
   */
  async function sendTest(id: string, type?: string) {
    const endpoint = read().find((e) => e.id === id);
    if (!endpoint) throw new Error("Webhook not found.");
    const eventType = type ?? endpoint.events.find((e) => e !== ALL_EVENTS) ?? WEBHOOK_EVENTS[0];
    const schema = WEBHOOK_SCHEMAS.find((s) => s.eventType === eventType);
    if (!schema) throw new Error(`Unknown event: ${eventType}`);
    const event = envelope(eventType, { ...schema.example }, true);
    enqueue(event as unknown as Record<string, unknown>, endpoint.url, endpoint.secret);
    await process();
    return event;
  }

  return { list: read, register, update, remove, rotateSecret, dispatch, sendTest };
}

export type WebhookRegistry = ReturnType<typeof createWebhookRegistry>;
