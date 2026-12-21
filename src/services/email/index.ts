/**
 * Email service integration (stand-in; no real provider bundled).
 * Env (read lazily by createHttpEmailProvider): EMAIL_API_URL, EMAIL_API_KEY.
 * Scheduling is an in-memory queue; real scheduling needs a job runner calling processDue().
 */
export interface Attachment { filename: string; contentType: string; data: Uint8Array | string }
export interface EmailMessage { to: string; subject: string; html: string; attachments?: Array<{ filename: string; contentType: string; contentBase64: string }> }
export interface EmailProvider { send(msg: EmailMessage): Promise<{ id: string }> }

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export const ALLOWED_ATTACHMENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain', 'text/csv'];

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Replace {{var}} with HTML-escaped values; missing vars become empty. */
export function renderTemplate(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => (k in vars ? escapeHtml(String(vars[k])) : ''));
}

export function encodeAttachment(a: Attachment) {
  if (!ALLOWED_ATTACHMENT_TYPES.includes(a.contentType)) throw new Error(`Attachment type not allowed: ${a.contentType}`);
  const bytes = typeof a.data === 'string' ? new TextEncoder().encode(a.data) : a.data;
  if (bytes.length > MAX_ATTACHMENT_BYTES) throw new Error('Attachment too large');
  return { filename: a.filename, contentType: a.contentType, contentBase64: Buffer.from(bytes).toString('base64') };
}

export function createHttpEmailProvider(fetchImpl: typeof fetch = fetch): EmailProvider {
  return {
    async send(msg) {
      const url = process.env.EMAIL_API_URL;
      const key = process.env.EMAIL_API_KEY;
      if (!url || !key) throw new Error('EMAIL_API_URL and EMAIL_API_KEY must be set');
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify(msg),
      });
      if (!res.ok) throw new Error(`Email provider error ${res.status}`);
      return (await res.json()) as { id: string };
    },
  };
}

export interface SendInput {
  to: string;
  subject: string;
  html?: string;
  template?: string;
  vars?: Record<string, string | number>;
  attachments?: Attachment[];
}

export function createEmailClient(provider: EmailProvider, now: () => number = Date.now) {
  const queue: Array<{ msg: EmailMessage; sendAt: number }> = [];
  const build = (i: SendInput): EmailMessage => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.to)) throw new Error('Invalid recipient');
    const html = i.template !== undefined ? renderTemplate(i.template, i.vars ?? {}) : i.html ?? '';
    return { to: i.to, subject: i.subject, html, attachments: i.attachments?.map(encodeAttachment) };
  };
  return {
    send: (i: SendInput) => provider.send(build(i)),
    schedule(i: SendInput, sendAt: number) {
      queue.push({ msg: build(i), sendAt });
    },
    pending: () => queue.length,
    async processDue() {
      const due = queue.filter((q) => q.sendAt <= now());
      for (const q of due) {
        queue.splice(queue.indexOf(q), 1);
        await provider.send(q.msg);
      }
      return due.length;
    },
  };
}
