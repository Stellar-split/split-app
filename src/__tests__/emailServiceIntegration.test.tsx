import { createEmailClient, createHttpEmailProvider, renderTemplate, encodeAttachment, MAX_ATTACHMENT_BYTES } from '@/services/email';
import { createMockFetch } from '@/test-utils';

const provider = () => ({ send: jest.fn(async () => ({ id: 'e1' })) });

describe('email service integration', () => {
  it('sends an email', async () => {
    const p = provider();
    expect(await createEmailClient(p).send({ to: 'a@b.co', subject: 's', html: '<p>x</p>' })).toEqual({ id: 'e1' });
    expect(p.send).toHaveBeenCalled();
  });
  it('rejects invalid recipients', async () => {
    expect(() => createEmailClient(provider()).send({ to: 'bad', subject: 's' })).toThrow('Invalid recipient');
  });
  it('renders templates with escaping', () => {
    expect(renderTemplate('Hi {{ name }}{{x}}', { name: '<b>"A"</b>' })).toBe('Hi &lt;b&gt;&quot;A&quot;&lt;/b&gt;');
  });
  it('sends templated emails', async () => {
    const p = provider();
    await createEmailClient(p).send({ to: 'a@b.co', subject: 's', template: 'Hi {{n}}', vars: { n: 'Ada' } });
    expect(p.send).toHaveBeenCalledWith(expect.objectContaining({ html: 'Hi Ada' }));
  });
  it('encodes attachments as base64', () => {
    expect(encodeAttachment({ filename: 'a.txt', contentType: 'text/plain', data: 'hi' }).contentBase64).toBe('aGk=');
  });
  it('rejects disallowed or oversized attachments', () => {
    expect(() => encodeAttachment({ filename: 'a.exe', contentType: 'application/x-msdownload', data: 'x' })).toThrow();
    expect(() => encodeAttachment({ filename: 'a.txt', contentType: 'text/plain', data: new Uint8Array(MAX_ATTACHMENT_BYTES + 1) })).toThrow('too large');
  });
  it('schedules and processes due emails', async () => {
    let t = 0;
    const p = provider();
    const c = createEmailClient(p, () => t);
    c.schedule({ to: 'a@b.co', subject: 's', html: 'x' }, 5);
    expect(await c.processDue()).toBe(0);
    t = 5;
    expect(await c.processDue()).toBe(1);
    expect(c.pending()).toBe(0);
  });
  it('http provider posts using env config', async () => {
    process.env.EMAIL_API_URL = 'https://mail.test/send';
    process.env.EMAIL_API_KEY = 'k';
    const f = createMockFetch({ body: { id: 'q' } });
    const r = await createHttpEmailProvider(f as unknown as typeof fetch).send({ to: 'a@b.co', subject: 's', html: 'x' });
    expect(r).toEqual({ id: 'q' });
  });
});
