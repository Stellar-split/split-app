import React from "react";
import { TextEncoder } from "util";
import { render, screen, fireEvent, act } from "@testing-library/react";
import IntegrationsPanel from "../components/IntegrationsPanel";
import {
  IntegrationRegistry,
  buildShareUrl,
  createAnalyticsHub,
  createPaymentWithFallback,
  hostedCheckoutGateway,
  httpEmailProvider,
  sendEmailWithFallback,
  share,
  stellarSep7Gateway,
  type EmailMessage,
} from "../lib/integrations/thirdParty";

Object.defineProperty(globalThis, "TextEncoder", { configurable: true, value: TextEncoder });

const DEST = "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H";
const ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";

function jsonResponse(status: number, body: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body) } as Response;
}

const message: EmailMessage = { to: ["payer@example.com"], from: "billing@split.app", subject: "Invoice INV-1", text: "You owe 10 USDC" };

describe("Third-party service integrations", () => {
  it("builds a SEP-7 wallet payment link for Stellar and validates the request", async () => {
    const gateway = stellarSep7Gateway();
    const session = await gateway.createPayment({ invoiceId: "INV-1", amount: "12.5", assetCode: "USDC", assetIssuer: ISSUER, destination: DEST });
    const params = new URLSearchParams(session.url.replace("web+stellar:pay?", ""));
    expect(session.url.startsWith("web+stellar:pay?")).toBe(true);
    expect(Object.fromEntries(params)).toEqual({
      destination: DEST,
      amount: "12.5",
      asset_code: "USDC",
      asset_issuer: ISSUER,
      memo: "INV-1",
      memo_type: "MEMO_TEXT",
    });

    const xlm = await gateway.createPayment({ invoiceId: "INV-2", amount: "1", assetCode: "XLM", destination: DEST });
    expect(xlm.url).not.toContain("asset_code");
    await expect(gateway.createPayment({ invoiceId: "x", amount: "1", assetCode: "XLM", destination: "GBAD" })).rejects.toThrow("Invalid Stellar destination");
    await expect(gateway.createPayment({ invoiceId: "x", amount: "0.123456789", assetCode: "XLM", destination: DEST })).rejects.toThrow("at most 7 decimals");
    await expect(gateway.createPayment({ invoiceId: "x", amount: "1", assetCode: "USDC", destination: DEST })).rejects.toThrow("needs an asset issuer");
  });

  it("creates a hosted checkout session and falls back to the next gateway on failure", async () => {
    const fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(503))
      .mockResolvedValueOnce(jsonResponse(200, { id: "cs_42", url: "https://pay.example/cs_42" }));
    const primary = hostedCheckoutGateway({ id: "ramp-a", name: "Ramp A", sessionEndpoint: "https://a.example/sessions", apiKey: "ka", returnUrl: "https://split.app/done", fetch });
    const secondary = hostedCheckoutGateway({ id: "ramp-b", name: "Ramp B", sessionEndpoint: "https://b.example/sessions", apiKey: "kb", returnUrl: "https://split.app/done", fetch });
    const request = { invoiceId: "INV-7", amount: "20", assetCode: "USDC", destination: DEST };

    const session = await createPaymentWithFallback([primary, secondary], request);
    expect(session).toEqual({ gateway: "ramp-b", url: "https://pay.example/cs_42", reference: "cs_42" });
    const [url, init] = fetch.mock.calls[1];
    expect(url).toBe("https://b.example/sessions");
    expect(init.headers.Authorization).toBe("Bearer kb");
    expect(JSON.parse(init.body)).toMatchObject({ reference: "INV-7", amount: "20", currency: "USDC", returnUrl: "https://split.app/done" });

    fetch.mockResolvedValue(jsonResponse(500));
    await expect(createPaymentWithFallback([primary, secondary], request)).rejects.toThrow("Ramp A: Ramp A returned HTTP 500; Ramp B: Ramp B returned HTTP 500");
  });

  it("sends email through each provider's API format", async () => {
    const fetch = jest.fn().mockResolvedValue(jsonResponse(200, { id: "re_1", MessageID: "pm_1" }));

    await expect(httpEmailProvider("resend", "re_key", fetch).send(message)).resolves.toEqual({ provider: "resend", id: "re_1" });
    await httpEmailProvider("sendgrid", "sg_key", fetch).send(message);
    await expect(httpEmailProvider("postmark", "pm_key", fetch).send(message)).resolves.toEqual({ provider: "postmark", id: "pm_1" });

    const [resend, sendgrid, postmark] = fetch.mock.calls;
    expect(resend[0]).toBe("https://api.resend.com/emails");
    expect(resend[1].headers.Authorization).toBe("Bearer re_key");
    expect(JSON.parse(sendgrid[1].body)).toMatchObject({
      personalizations: [{ to: [{ email: "payer@example.com" }] }],
      from: { email: "billing@split.app" },
      content: [{ type: "text/plain", value: "You owe 10 USDC" }],
    });
    expect(postmark[1].headers["X-Postmark-Server-Token"]).toBe("pm_key");
    expect(JSON.parse(postmark[1].body)).toMatchObject({ To: "payer@example.com", Subject: "Invoice INV-1" });
  });

  it("fails over to a backup email provider but never sends an invalid message", async () => {
    const fetch = jest.fn().mockResolvedValueOnce(jsonResponse(500)).mockResolvedValueOnce(jsonResponse(200, { MessageID: "pm_9" }));
    const providers = [httpEmailProvider("resend", "k", fetch), httpEmailProvider("postmark", "k", fetch)];

    await expect(sendEmailWithFallback(providers, message)).resolves.toEqual({ provider: "postmark", id: "pm_9" });

    fetch.mockClear();
    await expect(sendEmailWithFallback(providers, { ...message, to: ["not-an-email"], subject: "" })).rejects.toThrow(
      "Invalid email address: not-an-email Subject is required.",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("sends analytics to every destination only after consent, without personal data", () => {
    const a = jest.fn();
    const b = jest.fn(() => {
      throw new Error("blocked by extension");
    });
    const c = jest.fn();
    const hub = createAnalyticsHub([{ id: "a", track: a }, { id: "b", track: b }, { id: "c", track: c }]);

    hub.track("invoice_created", { invoiceId: "INV-1", email: "x@y.com", payerName: "Ada", amount: 10 });
    expect(a).not.toHaveBeenCalled();
    expect(hub.queued()).toBe(1);

    hub.setConsent("granted");
    expect(a).toHaveBeenCalledWith("invoice_created", { invoiceId: "INV-1", amount: 10 });
    expect(c).toHaveBeenCalledTimes(1); // a failing destination did not stop the next one

    const denied = createAnalyticsHub([{ id: "a", track: a }]);
    a.mockClear();
    denied.track("page_view");
    denied.setConsent("denied");
    denied.track("page_view");
    expect(a).not.toHaveBeenCalled();
    expect(denied.queued()).toBe(0);
  });

  it("builds share links for each social network", () => {
    const data = { url: "https://split.app/i/INV-1", text: "Chip in for dinner", hashtags: ["StellarSplit"] };
    expect(buildShareUrl("x", data)).toBe(
      "https://twitter.com/intent/tweet?url=https%3A%2F%2Fsplit.app%2Fi%2FINV-1&text=Chip%20in%20for%20dinner&hashtags=StellarSplit",
    );
    expect(buildShareUrl("facebook", data)).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fsplit.app%2Fi%2FINV-1");
    expect(buildShareUrl("whatsapp", data)).toBe("https://wa.me/?text=Chip%20in%20for%20dinner%20https%3A%2F%2Fsplit.app%2Fi%2FINV-1");
    expect(buildShareUrl("telegram", data)).toContain("https://t.me/share/url?url=https%3A%2F%2Fsplit.app");
    expect(buildShareUrl("email", data)).toBe("mailto:?subject=Chip%20in%20for%20dinner&body=https%3A%2F%2Fsplit.app%2Fi%2FINV-1");
  });

  it("uses the native share sheet when available and falls back to a share link", async () => {
    const open = jest.fn();
    const data = { url: "https://split.app/i/INV-1", text: "Pay your share" };

    const nativeShare = jest.fn().mockResolvedValue(undefined);
    expect(await share("x", data, { share: nativeShare } as unknown as Navigator, open)).toBe("native");
    expect(open).not.toHaveBeenCalled();

    const cancelled = jest.fn().mockRejectedValue(Object.assign(new Error("cancel"), { name: "AbortError" }));
    expect(await share("x", data, { share: cancelled } as unknown as Navigator, open)).toBe("cancelled");
    expect(open).not.toHaveBeenCalled();

    expect(await share("linkedin", data, {} as Navigator, open)).toBe("link");
    expect(open).toHaveBeenCalledWith("https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fsplit.app%2Fi%2FINV-1");
  });

  it("shows integrations by category and only lets configured ones be enabled", () => {
    const registry = new IntegrationRegistry()
      .register({ id: "stellar-sep7", name: "Stellar wallet", category: "payment", configured: true })
      .register({ id: "sendgrid", name: "SendGrid", category: "email", configured: false })
      .register({ id: "plausible", name: "Plausible", category: "analytics", configured: true });
    render(<IntegrationsPanel registry={registry} />);

    expect(screen.getByRole("heading", { name: "Payment gateways" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Social media" })).not.toBeInTheDocument();
    expect(screen.getByTestId("status-stellar-sep7")).toHaveTextContent("Connected");
    expect(screen.getByTestId("status-sendgrid")).toHaveTextContent("Not configured");
    expect(screen.getByRole("switch", { name: "Enable SendGrid" })).toBeDisabled();

    fireEvent.click(screen.getByRole("switch", { name: "Enable Plausible" }));
    expect(screen.getByTestId("status-plausible")).toHaveTextContent("Disabled");
    expect(registry.isEnabled("plausible")).toBe(false);

    expect(() => registry.setEnabled("sendgrid", true)).toThrow("SendGrid is not configured.");
    act(() => registry.register({ id: "sendgrid", name: "SendGrid", category: "email", configured: true }));
    expect(screen.getByTestId("status-sendgrid")).toHaveTextContent("Connected");
  });
});
