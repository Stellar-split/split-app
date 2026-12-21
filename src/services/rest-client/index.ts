/**
 * Typed REST client with base URL, interceptors, error normalisation and timeout.
 * Standalone: does not modify src/lib/apiClient.ts. fetch is injectable.
 */
export interface RestRequest { method: string; url: string; headers: Record<string, string>; body?: unknown; signal?: AbortSignal }
export interface RestResponse<T = unknown> { status: number; headers: Record<string, string>; data: T }
export type FetchFn = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  ok: boolean; status: number; headers?: { forEach(cb: (v: string, k: string) => void): void }; text(): Promise<string>;
}>;

export class ApiError extends Error {
  constructor(message: string, public status: number, public body: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RestClientOptions { baseUrl: string; fetchImpl: FetchFn; timeoutMs?: number; headers?: Record<string, string> }

export class RestClient {
  private reqInterceptors: Array<(r: RestRequest) => RestRequest | Promise<RestRequest>> = [];
  private resInterceptors: Array<(r: RestResponse) => RestResponse | Promise<RestResponse>> = [];

  constructor(private opts: RestClientOptions) {}

  onRequest(fn: (r: RestRequest) => RestRequest | Promise<RestRequest>): void { this.reqInterceptors.push(fn); }
  onResponse(fn: (r: RestResponse) => RestResponse | Promise<RestResponse>): void { this.resInterceptors.push(fn); }

  async request<T = unknown>(method: string, path: string, body?: unknown): Promise<RestResponse<T>> {
    let req: RestRequest = {
      method,
      url: this.opts.baseUrl.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, ''),
      headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...this.opts.headers },
      body,
    };
    for (const i of this.reqInterceptors) req = await i(req);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs ?? 10000);
    let res;
    try {
      res = await this.opts.fetchImpl(req.url, {
        method: req.method,
        headers: req.headers,
        body: req.body === undefined ? undefined : JSON.stringify(req.body),
        signal: controller.signal,
      });
    } catch (e) {
      if (controller.signal.aborted) throw new ApiError('Request timed out', 0, null);
      throw new ApiError(e instanceof Error ? e.message : 'Network error', 0, null);
    } finally {
      clearTimeout(timer);
    }

    const text = await res.text();
    let data: unknown = text;
    try { data = text ? JSON.parse(text) : null; } catch { /* keep raw text */ }
    if (!res.ok) throw new ApiError(`Request failed with status ${res.status}`, res.status, data);

    const headers: Record<string, string> = {};
    res.headers?.forEach((v, k) => { headers[k] = v; });
    let out: RestResponse = { status: res.status, headers, data };
    for (const i of this.resInterceptors) out = await i(out);
    return out as RestResponse<T>;
  }

  get<T = unknown>(path: string) { return this.request<T>('GET', path); }
  post<T = unknown>(path: string, body?: unknown) { return this.request<T>('POST', path, body); }
  put<T = unknown>(path: string, body?: unknown) { return this.request<T>('PUT', path, body); }
  delete<T = unknown>(path: string) { return this.request<T>('DELETE', path); }
}
