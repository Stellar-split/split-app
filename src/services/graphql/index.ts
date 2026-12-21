/**
 * Minimal GraphQL client over fetch (no graphql-js/apollo).
 * Queries are cached in memory by query+variables with a TTL; any mutation clears the cache.
 */
export type GqlFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export class GraphQLError extends Error {
  constructor(message: string, public errors: Array<{ message: string }> = [], public status = 200) {
    super(message);
    this.name = 'GraphQLError';
  }
}

export interface GraphQLClientOptions {
  endpoint: string;
  fetchImpl: GqlFetch;
  headers?: Record<string, string>;
  cacheTtlMs?: number;
  now?: () => number;
}

export class GraphQLClient {
  private cache = new Map<string, { at: number; data: unknown }>();
  private now: () => number;
  constructor(private opts: GraphQLClientOptions) { this.now = opts.now ?? Date.now; }

  private async execute<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const res = await this.opts.fetchImpl(this.opts.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...this.opts.headers },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new GraphQLError(`HTTP ${res.status}`, [], res.status);
    const json = await res.json();
    if (json.errors?.length) throw new GraphQLError(json.errors[0].message, json.errors);
    return json.data as T;
  }

  async query<T = unknown>(query: string, variables?: Record<string, unknown>, opts: { noCache?: boolean } = {}): Promise<T> {
    const key = JSON.stringify([query, variables ?? {}]);
    const hit = this.cache.get(key);
    const ttl = this.opts.cacheTtlMs ?? 30000;
    if (!opts.noCache && hit && this.now() - hit.at < ttl) return hit.data as T;
    const data = await this.execute<T>(query, variables);
    this.cache.set(key, { at: this.now(), data });
    return data;
  }

  async mutate<T = unknown>(mutation: string, variables?: Record<string, unknown>): Promise<T> {
    const data = await this.execute<T>(mutation, variables);
    this.clearCache();
    return data;
  }

  clearCache(): void { this.cache.clear(); }
  get cacheSize(): number { return this.cache.size; }
}
