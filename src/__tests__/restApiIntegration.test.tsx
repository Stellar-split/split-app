/** @jest-environment node */
import { RestClient, ApiError, FetchFn } from '@/services/rest-client';

const reply = (status: number, body: unknown): ReturnType<FetchFn> =>
  Promise.resolve({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { forEach: (cb: (v: string, k: string) => void) => cb('application/json', 'content-type') } });

const mk = (f: jest.Mock, extra = {}) => new RestClient({ baseUrl: 'https://api.test/v1/', fetchImpl: f as unknown as FetchFn, ...extra });

describe('REST API integration', () => {
  it('sends GET to joined base URL', async () => {
    const f = jest.fn(() => reply(200, { a: 1 }));
    const res = await mk(f).get<{ a: number }>('/items');
    expect(f.mock.calls[0][0]).toBe('https://api.test/v1/items');
    expect(res.data.a).toBe(1);
  });

  it('serialises JSON bodies on POST', async () => {
    const f = jest.fn(() => reply(201, { id: 2 }));
    await mk(f).post('items', { n: 'x' });
    const init = (f.mock.calls[0] as any)[1];
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"n":"x"}');
    expect(init.headers['Content-Type']).toBe('application/json');
  });

  it('applies request interceptors', async () => {
    const f = jest.fn(() => reply(200, {}));
    const c = mk(f);
    c.onRequest((r) => ({ ...r, headers: { ...r.headers, Authorization: 'Bearer t' } }));
    await c.get('x');
    expect((f.mock.calls[0] as any)[1].headers.Authorization).toBe('Bearer t');
  });

  it('applies response interceptors', async () => {
    const c = mk(jest.fn(() => reply(200, { v: 1 })));
    c.onResponse((r) => ({ ...r, data: { v: 2 } }));
    expect((await c.get<{ v: number }>('x')).data.v).toBe(2);
  });

  it('normalises HTTP errors into ApiError', async () => {
    const c = mk(jest.fn(() => reply(404, { message: 'nope' })));
    await expect(c.get('x')).rejects.toMatchObject({ name: 'ApiError', status: 404, body: { message: 'nope' } });
  });

  it('wraps network failures', async () => {
    const c = mk(jest.fn(() => Promise.reject(new Error('down'))));
    const err = await c.get('x').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });

  it('aborts on timeout', async () => {
    const f = jest.fn((_u: string, init: any) => new Promise((_r, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted')))));
    const err = await mk(f as any, { timeoutMs: 5 }).get('x').catch((e) => e);
    expect(err.message).toBe('Request timed out');
  });
});
