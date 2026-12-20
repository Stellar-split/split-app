import { createSmsClient, createHttpSmsProvider, isValidE164 } from '@/services/sms';
import { createMockFetch } from '@/test-utils';

const provider = () => ({ send: jest.fn(async () => ({ id: 'p1' })) });

describe('sms service integration', () => {
  it('validates E.164 numbers', () => {
    expect(isValidE164('+2348012345678')).toBe(true);
    expect(isValidE164('0801')).toBe(false);
  });
  it('sends a message and tracks it as sent', async () => {
    const c = createSmsClient(provider());
    const r = await c.send({ to: '+2348012345678', body: 'hi' });
    expect(r.status).toBe('sent');
    expect(c.getStatus('p1')).toBe('sent');
  });
  it('marks failed when provider throws', async () => {
    const c = createSmsClient({ send: async () => { throw new Error('x'); } });
    expect((await c.send({ to: '+2348012345678', body: 'hi' })).status).toBe('failed');
  });
  it('updates delivery status', async () => {
    const c = createSmsClient(provider());
    await c.send({ to: '+2348012345678', body: 'hi' });
    expect(c.updateStatus('p1', 'delivered')).toBe(true);
    expect(c.getStatus('p1')).toBe('delivered');
    expect(c.updateStatus('nope', 'failed')).toBe(false);
  });
  it('schedules and processes due messages', async () => {
    let t = 0;
    const p = provider();
    const c = createSmsClient(p, () => t);
    c.schedule({ to: '+2348012345678', body: 'later' }, 10);
    expect(await c.processDue()).toHaveLength(0);
    t = 10;
    expect(await c.processDue()).toHaveLength(1);
    expect(p.send).toHaveBeenCalledTimes(1);
  });
  it('http provider posts using env config', async () => {
    process.env.SMS_API_URL = 'https://sms.test/send';
    process.env.SMS_API_KEY = 'k';
    const f = createMockFetch({ body: { id: 'z' } });
    expect(await createHttpSmsProvider(f as unknown as typeof fetch).send({ to: '+2348012345678', body: 'a' })).toEqual({ id: 'z' });
    expect(f).toHaveBeenCalled();
  });
});
