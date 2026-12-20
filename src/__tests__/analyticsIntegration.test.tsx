import { createAnalyticsIntegration } from '@/services/analytics-integration';

const fakeClient = () => ({ init: jest.fn(), track: jest.fn(), flush: jest.fn() });

describe('analytics integration', () => {
  it('works with default client', () => {
    expect(createAnalyticsIntegration().track('a').name).toBe('a');
  });
  it('forwards events to the client', () => {
    const c = fakeClient();
    createAnalyticsIntegration(c).track('pay', { amount: 1 });
    expect(c.track).toHaveBeenCalledWith('pay', { amount: 1, userId: undefined });
  });
  it('rejects empty event names', () => {
    expect(() => createAnalyticsIntegration(fakeClient()).track('')).toThrow();
  });
  it('identifies users and merges traits', () => {
    const a = createAnalyticsIntegration(fakeClient());
    a.identify('u1', { plan: 'free' });
    a.identify('u1', { team: 'x' });
    expect(a.getUser('u1')).toEqual({ plan: 'free', team: 'x' });
  });
  it('attributes events to identified user', () => {
    const a = createAnalyticsIntegration(fakeClient());
    a.identify('u1');
    expect(a.track('e').userId).toBe('u1');
  });
  it('reports counts and unique users', () => {
    const a = createAnalyticsIntegration(fakeClient());
    a.identify('u1'); a.track('e'); a.track('e');
    a.identify('u2'); a.track('f');
    expect(a.report()).toEqual({ total: 3, uniqueUsers: 2, byEvent: { e: 2, f: 1 } });
  });
  it('filters report by time range and flushes', () => {
    let t = 0;
    const c = fakeClient();
    const a = createAnalyticsIntegration(c, () => t++);
    a.track('e'); a.track('e'); a.track('e');
    expect(a.report({ from: 1 }).total).toBe(2);
    a.flush();
    expect(c.flush).toHaveBeenCalled();
  });
});
