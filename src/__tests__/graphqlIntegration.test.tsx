/** @jest-environment node */
import { GraphQLClient, GraphQLError, GqlFetch } from '@/services/graphql';

const ok = (data: unknown) => Promise.resolve({ ok: true, status: 200, json: async () => ({ data }) });

describe('GraphQL integration', () => {
  let f: jest.Mock;
  let t: number;
  const mk = () => new GraphQLClient({ endpoint: 'https://gql.test/graphql', fetchImpl: f as unknown as GqlFetch, cacheTtlMs: 1000, now: () => t });
  beforeEach(() => { f = jest.fn(() => ok({ x: 1 })); t = 0; });

  it('posts query and variables', async () => {
    await mk().query('query Q($id: ID!){x}', { id: '1' });
    const init = f.mock.calls[0][1];
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ query: 'query Q($id: ID!){x}', variables: { id: '1' } });
  });

  it('returns data from queries', async () => {
    expect(await mk().query('{x}')).toEqual({ x: 1 });
  });

  it('executes mutations', async () => {
    expect(await mk().mutate('mutation{x}', { a: 1 })).toEqual({ x: 1 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('caches identical queries', async () => {
    const c = mk();
    await c.query('{x}'); await c.query('{x}');
    expect(f).toHaveBeenCalledTimes(1);
    expect(c.cacheSize).toBe(1);
  });

  it('expires cache after the TTL', async () => {
    const c = mk();
    await c.query('{x}'); t = 1500; await c.query('{x}');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('invalidates cache on mutation', async () => {
    const c = mk();
    await c.query('{x}'); await c.mutate('mutation{y}'); await c.query('{x}');
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('throws GraphQLError for errors array', async () => {
    f.mockImplementation(() => Promise.resolve({ ok: true, status: 200, json: async () => ({ errors: [{ message: 'bad' }] }) }));
    await expect(mk().query('{x}')).rejects.toBeInstanceOf(GraphQLError);
  });

  it('throws on HTTP failure and does not cache it', async () => {
    f.mockImplementation(() => Promise.resolve({ ok: false, status: 500, json: async () => ({}) }));
    const c = mk();
    await expect(c.query('{x}')).rejects.toMatchObject({ status: 500 });
    expect(c.cacheSize).toBe(0);
  });
});
