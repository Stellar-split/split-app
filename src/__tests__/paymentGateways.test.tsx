/** @jest-environment node */
import {
  GatewayRegistry, MockGateway, HttpGateway, PaymentProcessor, GatewayError,
  normalizeGatewayError, signWebhook, verifyWebhookSignature,
} from "@/services/payment-gateways";

const req = { amount: 10, currency: "USD", reference: "inv1", idempotencyKey: "k1" };

describe("payment gateways", () => {
  it("registers and lists gateways", () => {
    const r = new GatewayRegistry();
    r.register(new MockGateway());
    expect(r.list()).toEqual(["mock"]);
    expect(() => r.get("nope")).toThrow(GatewayError);
  });
  it("processes a payment with the mock gateway", async () => {
    const r = new GatewayRegistry();
    r.register(new MockGateway());
    const res = await new PaymentProcessor(r).process("mock", req);
    expect(res.status).toBe("succeeded");
  });
  it("is idempotent for the same key", async () => {
    const g = new MockGateway();
    const r = new GatewayRegistry();
    r.register(g);
    const p = new PaymentProcessor(r);
    await p.process("mock", req);
    await p.process("mock", req);
    expect(g.calls).toBe(1);
  });
  it("normalises declines and invalid requests", async () => {
    const r = new GatewayRegistry();
    r.register(new MockGateway());
    const p = new PaymentProcessor(r);
    await expect(p.process("mock", { ...req, amount: 13, idempotencyKey: "a" })).rejects.toMatchObject({ code: "declined" });
    await expect(p.process("mock", { ...req, amount: 0, idempotencyKey: "b" })).rejects.toMatchObject({ code: "invalid_request" });
  });
  it("http gateway maps responses via injected fetch", async () => {
    const ok = new HttpGateway("h", "http://x", "key", async () => ({ ok: true, status: 200, json: async () => ({ id: "1", status: "succeeded", amount: 10, currency: "USD" }) }));
    expect((await ok.charge(req)).id).toBe("1");
    const bad = new HttpGateway("h", "http://x", "key", async () => ({ ok: false, status: 503, json: async () => ({}) }));
    await expect(bad.charge(req)).rejects.toMatchObject({ code: "network", retryable: true });
  });
  it("normalises unknown errors", () => {
    expect(normalizeGatewayError(new Error("fetch failed")).code).toBe("network");
    expect(normalizeGatewayError("boom").code).toBe("unknown");
  });
  it("verifies webhook signatures", () => {
    const sig = signWebhook("{}", "s3cret");
    expect(verifyWebhookSignature("{}", sig, "s3cret")).toBe(true);
    expect(verifyWebhookSignature("{}", sig, "other")).toBe(false);
    expect(verifyWebhookSignature("{}", "short", "s3cret")).toBe(false);
  });
});
