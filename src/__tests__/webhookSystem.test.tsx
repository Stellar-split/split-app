import { webcrypto } from "crypto";
import { TextEncoder } from "util";
import { enqueue, getDeadLettered, processQueue, BACKOFF_DELAYS } from "../lib/webhookDeliveryQueue";
import { computeWebhookSignature } from "../lib/webhookSignature";
import { ALL_EVENTS, createWebhookRegistry, validateEndpointUrl, verifyWebhookSignature } from "../lib/webhookRegistry";

// jsdom has no SubtleCrypto or TextEncoder; use Node's for HMAC.
Object.defineProperty(globalThis, "TextEncoder", { configurable: true, value: TextEncoder });
Object.defineProperty(window, "crypto", { configurable: true, value: webcrypto });
Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });

type Call = { url: string; headers: Record<string, string>; body: string };

function mockFetch(statuses: number[] = []) {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: init.body as string });
    const status = statuses.length ? statuses.shift()! : 200;
    return { ok: status >= 200 && status < 300, status } as Response;
  }) as unknown as typeof fetch;
  return calls;
}

let counter = 0;
const registry = () => createWebhookRegistry({ randomBytes: (n) => new Uint8Array(n).fill(++counter % 255) });

describe("Webhook system", () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  it("registers endpoints with event subscriptions and a signing secret", () => {
    const hooks = registry();
    const endpoint = hooks.register({ url: "https://example.com/hooks", events: ["payment_received", "payment_received"], description: "Accounting" });

    expect(endpoint).toMatchObject({ url: "https://example.com/hooks", events: ["payment_received"], active: true, description: "Accounting" });
    expect(endpoint.secret).toMatch(/^whsec_[0-9a-f]{48}$/);
    expect(hooks.list()).toEqual([endpoint]);

    const rotated = hooks.rotateSecret(endpoint.id);
    expect(rotated.secret).not.toBe(endpoint.secret);
    expect(hooks.update(endpoint.id, { active: false }).active).toBe(false);
    expect(hooks.remove(endpoint.id)).toBe(true);
    expect(hooks.list()).toEqual([]);
  });

  it("rejects insecure URLs, unknown events and duplicates", () => {
    const hooks = registry();
    expect(validateEndpointUrl("http://localhost:3000/hook")).toBeNull();
    expect(validateEndpointUrl("not a url")).toBe("Enter a valid URL.");
    expect(() => hooks.register({ url: "http://example.com/hook", events: ["payment_received"] })).toThrow(/must use https/);
    expect(() => hooks.register({ url: "https://example.com/hook", events: [] })).toThrow("Choose at least one event.");
    expect(() => hooks.register({ url: "https://example.com/hook", events: ["payment_sent"] })).toThrow("Unknown event: payment_sent");
    hooks.register({ url: "https://example.com/hook", events: [ALL_EVENTS] });
    expect(() => hooks.register({ url: "https://example.com/hook", events: ["invoice_created"] })).toThrow("already registered");
  });

  it("delivers an event only to active endpoints subscribed to it, signed with each endpoint's secret", async () => {
    const calls = mockFetch();
    const hooks = registry();
    const payments = hooks.register({ url: "https://a.example/hook", events: ["payment_received"] });
    const everything = hooks.register({ url: "https://b.example/hook", events: [ALL_EVENTS] });
    hooks.register({ url: "https://c.example/hook", events: ["invoice_created"] });
    const paused = hooks.register({ url: "https://d.example/hook", events: ["payment_received"] });
    hooks.update(paused.id, { active: false });

    const { event, endpoints } = await hooks.dispatch("payment_received", { invoiceId: "INV-9", amount: "5" });

    expect(endpoints).toEqual([payments.id, everything.id]);
    expect(calls.map((c) => c.url)).toEqual(["https://a.example/hook", "https://b.example/hook"]);
    const body = JSON.parse(calls[0].body);
    expect(body).toEqual({ id: event.id, type: "payment_received", createdAt: event.createdAt, data: { invoiceId: "INV-9", amount: "5" } });
    expect(await verifyWebhookSignature(payments.secret, calls[0].body, calls[0].headers["X-Webhook-Signature"])).toBe(true);
    expect(await verifyWebhookSignature(everything.secret, calls[1].body, calls[1].headers["X-Webhook-Signature"])).toBe(true);
  });

  it("retries a failing endpoint with backoff and dead-letters it after the last attempt", async () => {
    const calls = mockFetch([500, 502, 503, 504]);
    let now = 1_000_000;
    jest.spyOn(Date, "now").mockImplementation(() => now);
    const hooks = registry();
    hooks.register({ url: "https://flaky.example/hook", events: ["invoice_created"] });

    await hooks.dispatch("invoice_created", { invoiceId: "INV-1" });
    expect(calls).toHaveLength(1);

    await processQueue(); // too early: not retried before its backoff
    expect(calls).toHaveLength(1);

    for (const delay of BACKOFF_DELAYS.slice(0, 3)) {
      now += delay;
      await processQueue();
    }
    expect(calls).toHaveLength(4);
    expect(getDeadLettered()).toEqual([expect.objectContaining({ url: "https://flaky.example/hook", lastError: "HTTP 504" })]);
  });

  it("does not lose deliveries queued while the queue is sending", async () => {
    // Bug fix: processQueue used to overwrite the queue with its own snapshot,
    // dropping anything enqueued while a request was in flight.
    let release!: () => void;
    global.fetch = jest.fn(
      () =>
        new Promise<Response>((resolve) => {
          release = () => resolve({ ok: false, status: 500 } as Response);
        }),
    ) as unknown as typeof fetch;

    enqueue({ n: 1 }, "https://a.example/hook");
    const running = processQueue();
    await new Promise((r) => setTimeout(r, 0));
    enqueue({ n: 2 }, "https://b.example/hook"); // arrives mid-flight
    release();
    await running;

    const queue = JSON.parse(localStorage.getItem("stellarsplit_webhook_queue")!);
    expect(queue.map((q: { payload: { n: number } }) => q.payload.n).sort()).toEqual([1, 2]);
  });

  it("sends a sample test event to a single endpoint", async () => {
    const calls = mockFetch();
    const hooks = registry();
    const target = hooks.register({ url: "https://a.example/hook", events: ["invoice_released"] });
    hooks.register({ url: "https://b.example/hook", events: [ALL_EVENTS] });
    hooks.update(target.id, { active: false }); // tests still go to paused endpoints

    const event = await hooks.sendTest(target.id);

    expect(calls.map((c) => c.url)).toEqual(["https://a.example/hook"]);
    expect(JSON.parse(calls[0].body)).toMatchObject({ type: "invoice_released", test: true, data: { event: "invoice_released" } });
    expect(event.test).toBe(true);
    await expect(hooks.sendTest("missing")).rejects.toThrow("Webhook not found.");
  });

  it("verifies signatures for receivers and rejects tampered bodies or wrong secrets", async () => {
    const body = JSON.stringify({ id: "evt_1", type: "payment_received", data: { amount: "10" } });
    const signature = await computeWebhookSignature("whsec_abc", body);

    expect(await verifyWebhookSignature("whsec_abc", body, signature)).toBe(true);
    expect(await verifyWebhookSignature("whsec_abc", body, signature.toUpperCase())).toBe(true);
    expect(await verifyWebhookSignature("whsec_abc", body.replace("10", "1000"), signature)).toBe(false);
    expect(await verifyWebhookSignature("whsec_other", body, signature)).toBe(false);
    expect(await verifyWebhookSignature("whsec_abc", body, undefined)).toBe(false);
  });
});
