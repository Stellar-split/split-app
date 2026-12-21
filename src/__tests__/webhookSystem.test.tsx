/** @jest-environment node */
import { WebhookService, signPayload, FetchLike } from '@/services/webhooks';

const make = (fetchImpl: FetchLike, sleeps: number[] = []) =>
  new WebhookService({ fetchImpl, sleep: async (ms) => { sleeps.push(ms); }, maxAttempts: 3, baseDelayMs: 100 });

describe('webhook system', () => {
  it('registers, lists and unregisters webhooks', () => {
    const s = make(jest.fn());
    const h = s.register('https://example.com/hook', 'sec', ['invoice.paid']);
    expect(s.list()).toHaveLength(1);
    expect(s.unregister(h.id)).toBe(true);
    expect(s.list()).toHaveLength(0);
  });

  it('rejects http and private hosts', () => {
    const s = make(jest.fn());
    expect(() => s.register('http://example.com', 's', ['*'])).toThrow();
    expect(() => s.register('https://localhost/x', 's', ['*'])).toThrow();
    expect(() => s.register('https://192.168.1.5/x', 's', ['*'])).toThrow();
  });

  it('delivers matching events with an HMAC signature', async () => {
    const f = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const s = make(f);
    s.register('https://example.com/hook', 'sec', ['invoice.paid']);
    await s.dispatch('invoice.paid', { id: 1 });
    await s.dispatch('other', {});
    expect(f).toHaveBeenCalledTimes(1);
    const init = f.mock.calls[0][1];
    expect(init.headers['X-Webhook-Signature']).toBe(`sha256=${signPayload('sec', init.body)}`);
  });

  it('retries with exponential backoff until success', async () => {
    const f = jest.fn().mockResolvedValueOnce({ ok: false, status: 500 }).mockRejectedValueOnce(new Error('net')).mockResolvedValue({ ok: true, status: 200 });
    const sleeps: number[] = [];
    const s = make(f, sleeps);
    s.register('https://example.com/hook', 'sec', ['*']);
    const [entry] = await s.dispatch('x', {});
    expect(entry.ok).toBe(true);
    expect(entry.attempts).toBe(3);
    expect(sleeps).toEqual([100, 200]);
  });

  it('gives up after max attempts and logs failure', async () => {
    const f = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    const s = make(f);
    s.register('https://example.com/hook', 'sec', ['*']);
    const [entry] = await s.dispatch('x', {});
    expect(entry.ok).toBe(false);
    expect(f).toHaveBeenCalledTimes(3);
    expect(entry.error).toBe('HTTP 503');
  });

  it('records deliveries in the log', async () => {
    const s = make(jest.fn().mockResolvedValue({ ok: true, status: 200 }));
    s.register('https://example.com/hook', 'sec', ['*']);
    await s.dispatch('a', {});
    expect(s.getLog()).toHaveLength(1);
    expect(s.getLog()[0]).toMatchObject({ event: 'a', ok: true, attempts: 1 });
  });
});
