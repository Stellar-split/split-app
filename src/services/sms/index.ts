/**
 * SMS service integration (stand-in; no real provider bundled).
 * Env (read lazily by createHttpSmsProvider): SMS_API_URL, SMS_API_KEY.
 * Scheduling is an in-memory queue; real scheduling needs a job runner calling processDue().
 */
export type DeliveryStatus = 'queued' | 'sent' | 'delivered' | 'failed';

export interface SmsMessage { to: string; body: string }
export interface SmsProvider { send(msg: SmsMessage): Promise<{ id: string }> }

export interface SmsRecord extends SmsMessage { id: string; status: DeliveryStatus; sendAt?: number }

const E164 = /^\+[1-9]\d{6,14}$/;
export const isValidE164 = (n: string): boolean => E164.test(n);

export function createHttpSmsProvider(fetchImpl: typeof fetch = fetch): SmsProvider {
  return {
    async send(msg) {
      const url = process.env.SMS_API_URL;
      const key = process.env.SMS_API_KEY;
      if (!url || !key) throw new Error('SMS_API_URL and SMS_API_KEY must be set');
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify(msg),
      });
      if (!res.ok) throw new Error(`SMS provider error ${res.status}`);
      return (await res.json()) as { id: string };
    },
  };
}

export function createSmsClient(provider: SmsProvider, now: () => number = Date.now) {
  const records = new Map<string, SmsRecord>();
  let seq = 0;
  const dispatch = async (rec: SmsRecord) => {
    try {
      const { id } = await provider.send({ to: rec.to, body: rec.body });
      rec.id = id;
      rec.status = 'sent';
    } catch (e) {
      rec.status = 'failed';
    }
    return rec;
  };
  const create = (msg: SmsMessage, sendAt?: number): SmsRecord => {
    if (!isValidE164(msg.to)) throw new Error('Invalid E.164 phone number');
    if (!msg.body) throw new Error('Message body required');
    const rec: SmsRecord = { ...msg, id: `local-${++seq}`, status: 'queued', sendAt };
    records.set(rec.id, rec);
    return rec;
  };
  return {
    async send(msg: SmsMessage) {
      const rec = create(msg);
      const old = rec.id;
      await dispatch(rec);
      if (rec.id !== old) { records.delete(old); records.set(rec.id, rec); }
      return rec;
    },
    schedule(msg: SmsMessage, sendAt: number) {
      return create(msg, sendAt);
    },
    async processDue() {
      const due = [...records.values()].filter((r) => r.status === 'queued' && r.sendAt !== undefined && r.sendAt <= now());
      for (const r of due) {
        const old = r.id;
        await dispatch(r);
        if (r.id !== old) { records.delete(old); records.set(r.id, r); }
      }
      return due;
    },
    /** Handler for provider delivery webhooks. */
    updateStatus(id: string, status: DeliveryStatus) {
      const r = records.get(id);
      if (!r) return false;
      r.status = status;
      return true;
    },
    getStatus: (id: string) => records.get(id)?.status,
  };
}
