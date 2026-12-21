/**
 * Third-party service integrations behind small adapter interfaces:
 *
 * - Payment gateways: a Stellar SEP-7 gateway (wallet deep link) and hosted
 *   checkout providers, with failover between gateways.
 * - Email services: HTTP adapters for Resend, SendGrid and Postmark, with
 *   address validation and failover.
 * - Analytics: fans events out to several destinations, only once the user
 *   has consented, holding events until then and dropping them on refusal.
 * - Social media: share links for the main networks plus the Web Share API.
 *
 * `IntegrationRegistry` tracks which integrations are configured and enabled.
 */

export type IntegrationCategory = "payment" | "email" | "analytics" | "social";

export interface Integration {
  id: string;
  name: string;
  category: IntegrationCategory;
  /** Whether the credentials/config it needs are present. */
  configured: boolean;
}

export interface IntegrationStatus extends Integration {
  enabled: boolean;
}

type Fetch = typeof fetch;

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export class IntegrationRegistry {
  private items = new Map<string, IntegrationStatus>();
  private listeners = new Set<() => void>();

  register(integration: Integration): this {
    this.items.set(integration.id, { ...integration, enabled: integration.configured });
    this.emit();
    return this;
  }

  /** Enables an integration. Unconfigured integrations cannot be enabled. */
  setEnabled(id: string, enabled: boolean): void {
    const item = this.items.get(id);
    if (!item) throw new Error(`Unknown integration: ${id}`);
    if (enabled && !item.configured) throw new Error(`${item.name} is not configured.`);
    item.enabled = enabled;
    this.emit();
  }

  list(category?: IntegrationCategory): IntegrationStatus[] {
    return [...this.items.values()].filter((i) => !category || i.category === category).map((i) => ({ ...i }));
  }

  isEnabled(id: string): boolean {
    return this.items.get(id)?.enabled ?? false;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }
}

// ---------------------------------------------------------------------------
// Payment gateways
// ---------------------------------------------------------------------------

export interface PaymentRequest {
  invoiceId: string;
  amount: string;
  assetCode: string;
  assetIssuer?: string;
  destination: string;
  memo?: string;
}

export interface PaymentSession {
  gateway: string;
  /** Where to send the payer: a wallet deep link or a hosted checkout page. */
  url: string;
  reference: string;
}

export interface PaymentGateway {
  id: string;
  name: string;
  createPayment(request: PaymentRequest): Promise<PaymentSession>;
}

const STELLAR_ACCOUNT = /^G[A-Z2-7]{55}$/;
const AMOUNT = /^\d+(\.\d{1,7})?$/;

/** Pays straight from the payer's Stellar wallet via a SEP-7 `web+stellar:pay` link. */
export function stellarSep7Gateway(): PaymentGateway {
  return {
    id: "stellar-sep7",
    name: "Stellar wallet",
    async createPayment(req) {
      if (!STELLAR_ACCOUNT.test(req.destination)) throw new Error("Invalid Stellar destination account.");
      if (!AMOUNT.test(req.amount) || Number(req.amount) <= 0) throw new Error("Amount must be positive with at most 7 decimals.");
      const params = new URLSearchParams({ destination: req.destination, amount: req.amount });
      if (req.assetCode !== "XLM") {
        if (!req.assetIssuer) throw new Error(`${req.assetCode} needs an asset issuer.`);
        params.set("asset_code", req.assetCode);
        params.set("asset_issuer", req.assetIssuer);
      }
      const memo = req.memo ?? req.invoiceId;
      if (new TextEncoder().encode(memo).length > 28) throw new Error("Memo must be 28 bytes or fewer.");
      params.set("memo", memo);
      params.set("memo_type", "MEMO_TEXT");
      return { gateway: "stellar-sep7", url: `web+stellar:pay?${params.toString()}`, reference: memo };
    },
  };
}

/**
 * A card/fiat on-ramp with a hosted checkout: POSTs the payment to the
 * provider's session endpoint and returns the checkout page it gives back.
 */
export function hostedCheckoutGateway(config: {
  id: string;
  name: string;
  sessionEndpoint: string;
  apiKey: string;
  returnUrl: string;
  fetch?: Fetch;
}): PaymentGateway {
  const doFetch = config.fetch ?? fetch;
  return {
    id: config.id,
    name: config.name,
    async createPayment(req) {
      const res = await doFetch(config.sessionEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          reference: req.invoiceId,
          amount: req.amount,
          currency: req.assetCode,
          destination: req.destination,
          returnUrl: config.returnUrl,
        }),
      });
      if (!res.ok) throw new Error(`${config.name} returned HTTP ${res.status}`);
      const body = (await res.json()) as { url?: string; id?: string };
      if (!body.url || !body.id) throw new Error(`${config.name} returned no checkout URL`);
      return { gateway: config.id, url: body.url, reference: body.id };
    },
  };
}

/** Tries each gateway in order and returns the first session created; collects every failure. */
export async function createPaymentWithFallback(gateways: PaymentGateway[], request: PaymentRequest): Promise<PaymentSession> {
  const failures: string[] = [];
  for (const gateway of gateways) {
    try {
      return await gateway.createPayment(request);
    } catch (error) {
      failures.push(`${gateway.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`No payment gateway could create the payment. ${failures.join("; ")}`);
}

// ---------------------------------------------------------------------------
// Email services
// ---------------------------------------------------------------------------

export interface EmailMessage {
  to: string[];
  from: string;
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
}

export interface EmailProvider {
  id: string;
  name: string;
  send(message: EmailMessage): Promise<{ provider: string; id?: string }>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmailMessage(message: EmailMessage): string[] {
  const problems: string[] = [];
  if (message.to.length === 0) problems.push("At least one recipient is required.");
  for (const address of [...message.to, message.from, ...(message.replyTo ? [message.replyTo] : [])]) {
    if (!EMAIL.test(address)) problems.push(`Invalid email address: ${address}`);
  }
  if (!message.subject.trim()) problems.push("Subject is required.");
  if (!message.html && !message.text) problems.push("A text or HTML body is required.");
  return problems;
}

type EmailService = "resend" | "sendgrid" | "postmark";

const EMAIL_SERVICES: Record<
  EmailService,
  { name: string; endpoint: string; headers: (key: string) => Record<string, string>; body: (m: EmailMessage) => unknown; id: (r: unknown) => string | undefined }
> = {
  resend: {
    name: "Resend",
    endpoint: "https://api.resend.com/emails",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    body: (m) => ({ from: m.from, to: m.to, subject: m.subject, html: m.html, text: m.text, reply_to: m.replyTo }),
    id: (r) => (r as { id?: string })?.id,
  },
  sendgrid: {
    name: "SendGrid",
    endpoint: "https://api.sendgrid.com/v3/mail/send",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    body: (m) => ({
      personalizations: [{ to: m.to.map((email) => ({ email })) }],
      from: { email: m.from },
      subject: m.subject,
      content: [...(m.text ? [{ type: "text/plain", value: m.text }] : []), ...(m.html ? [{ type: "text/html", value: m.html }] : [])],
      ...(m.replyTo ? { reply_to: { email: m.replyTo } } : {}),
    }),
    id: () => undefined,
  },
  postmark: {
    name: "Postmark",
    endpoint: "https://api.postmarkapp.com/email",
    headers: (key) => ({ "X-Postmark-Server-Token": key, Accept: "application/json" }),
    body: (m) => ({ From: m.from, To: m.to.join(","), Subject: m.subject, HtmlBody: m.html, TextBody: m.text, ReplyTo: m.replyTo }),
    id: (r) => (r as { MessageID?: string })?.MessageID,
  },
};

export function httpEmailProvider(service: EmailService, apiKey: string, doFetch: Fetch = fetch): EmailProvider {
  const spec = EMAIL_SERVICES[service];
  return {
    id: service,
    name: spec.name,
    async send(message) {
      const problems = validateEmailMessage(message);
      if (problems.length) throw new Error(problems.join(" "));
      const res = await doFetch(spec.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...spec.headers(apiKey) },
        body: JSON.stringify(spec.body(message)),
      });
      if (!res.ok) throw new Error(`${spec.name} returned HTTP ${res.status}`);
      const text = await res.text();
      return { provider: service, id: spec.id(text ? JSON.parse(text) : undefined) };
    },
  };
}

/** Sends through the first provider that accepts the message. Validation errors are not retried elsewhere. */
export async function sendEmailWithFallback(providers: EmailProvider[], message: EmailMessage) {
  const problems = validateEmailMessage(message);
  if (problems.length) throw new Error(problems.join(" "));
  const failures: string[] = [];
  for (const provider of providers) {
    try {
      return await provider.send(message);
    } catch (error) {
      failures.push(`${provider.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error(`Email could not be sent. ${failures.join("; ")}`);
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

export interface AnalyticsDestination {
  id: string;
  track(event: string, properties: Record<string, unknown>): void;
}

export type Consent = "granted" | "denied" | "unset";

const PII_KEYS = /email|phone|name|address|secret|seed|token|password/i;

/**
 * Sends each event to every destination, without properties that look like
 * personal data. Before consent events wait (up to `maxQueued`); granting
 * consent sends them, denying drops them. A failing destination does not
 * stop the others.
 */
export function createAnalyticsHub(destinations: AnalyticsDestination[], options: { consent?: Consent; maxQueued?: number } = {}) {
  let consent: Consent = options.consent ?? "unset";
  const maxQueued = options.maxQueued ?? 100;
  let queued: [string, Record<string, unknown>][] = [];

  const clean = (props: Record<string, unknown>) => Object.fromEntries(Object.entries(props).filter(([k]) => !PII_KEYS.test(k)));

  function send(event: string, props: Record<string, unknown>) {
    for (const destination of destinations) {
      try {
        destination.track(event, props);
      } catch {
        // one broken destination must not block the rest
      }
    }
  }

  return {
    track(event: string, properties: Record<string, unknown> = {}) {
      if (consent === "denied") return;
      const props = clean(properties);
      if (consent === "unset") {
        queued.push([event, props]);
        if (queued.length > maxQueued) queued.shift();
        return;
      }
      send(event, props);
    },
    setConsent(next: Exclude<Consent, "unset">) {
      consent = next;
      const pending = queued;
      queued = [];
      if (next === "granted") pending.forEach(([e, p]) => send(e, p));
    },
    queued: () => queued.length,
  };
}

// ---------------------------------------------------------------------------
// Social media
// ---------------------------------------------------------------------------

export type SocialNetwork = "x" | "facebook" | "linkedin" | "whatsapp" | "telegram" | "reddit" | "email";

export const SOCIAL_NETWORKS: { id: SocialNetwork; name: string }[] = [
  { id: "x", name: "X" },
  { id: "facebook", name: "Facebook" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "whatsapp", name: "WhatsApp" },
  { id: "telegram", name: "Telegram" },
  { id: "reddit", name: "Reddit" },
  { id: "email", name: "Email" },
];

export function buildShareUrl(network: SocialNetwork, share: { url: string; text?: string; hashtags?: string[] }): string {
  const url = encodeURIComponent(share.url);
  const text = encodeURIComponent(share.text ?? "");
  switch (network) {
    case "x": {
      const tags = share.hashtags?.length ? `&hashtags=${encodeURIComponent(share.hashtags.join(","))}` : "";
      return `https://twitter.com/intent/tweet?url=${url}&text=${text}${tags}`;
    }
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${url}`;
    case "whatsapp":
      return `https://wa.me/?text=${encodeURIComponent(`${share.text ? `${share.text} ` : ""}${share.url}`)}`;
    case "telegram":
      return `https://t.me/share/url?url=${url}&text=${text}`;
    case "reddit":
      return `https://www.reddit.com/submit?url=${url}&title=${text}`;
    case "email":
      return `mailto:?subject=${text}&body=${url}`;
  }
}

/** Uses the native share sheet when the browser has one, else opens the network's share page. */
export async function share(network: SocialNetwork, data: { url: string; text?: string }, nav: Navigator = navigator, open = (u: string) => window.open(u, "_blank", "noopener,noreferrer")) {
  if (typeof nav.share === "function") {
    try {
      await nav.share({ url: data.url, text: data.text });
      return "native" as const;
    } catch (error) {
      if ((error as { name?: string })?.name === "AbortError") return "cancelled" as const;
    }
  }
  open(buildShareUrl(network, data));
  return "link" as const;
}
