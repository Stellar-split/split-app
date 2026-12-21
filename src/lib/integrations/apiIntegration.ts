/**
 * A small client for external API integrations: request building, timeouts,
 * retries with backoff, response parsing and one error type for every way a
 * call can fail.
 */

export type ApiErrorKind = "http" | "network" | "timeout" | "parse";

/** Every failure of an integration call, with enough detail to decide what to do. */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly body: unknown;
  /** Whether repeating the same request could succeed. */
  readonly retryable: boolean;

  constructor(kind: ApiErrorKind, message: string, options: { status?: number; body?: unknown; cause?: unknown } = {}) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = options.status;
    this.body = options.body;
    this.retryable =
      kind === "network" || kind === "timeout" || (kind === "http" && (options.status === 429 || (options.status ?? 0) >= 500));
    if (options.cause !== undefined) (this as { cause?: unknown }).cause = options.cause;
  }
}

export type QueryValue = string | number | boolean | null | undefined | (string | number | boolean)[];

export interface RequestOptions<T> {
  query?: Record<string, QueryValue>;
  /** Sent as JSON unless it is FormData, a Blob, a string or URLSearchParams. */
  body?: unknown;
  headers?: Record<string, string>;
  /** Validates and narrows the parsed body. Throw to reject it. */
  parse?: (data: unknown) => T;
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
}

export interface ApiClientConfig {
  baseUrl: string;
  headers?: Record<string, string>;
  /** Returns an access token; sent as `Authorization: Bearer <token>`. */
  getToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /** Default per-request timeout. Defaults to 10 s. */
  timeoutMs?: number;
  /** Default retries for retryable failures. Defaults to 2. */
  retries?: number;
  /** Base backoff; doubles per attempt. Defaults to 300 ms. */
  retryDelayMs?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export interface ApiClient {
  request<T = unknown>(method: string, path: string, options?: RequestOptions<T>): Promise<T>;
  get<T = unknown>(path: string, options?: RequestOptions<T>): Promise<T>;
  post<T = unknown>(path: string, body?: unknown, options?: RequestOptions<T>): Promise<T>;
  put<T = unknown>(path: string, body?: unknown, options?: RequestOptions<T>): Promise<T>;
  patch<T = unknown>(path: string, body?: unknown, options?: RequestOptions<T>): Promise<T>;
  delete<T = unknown>(path: string, options?: RequestOptions<T>): Promise<T>;
}

/** Joins `baseUrl` and `path`, appending the query; null/undefined values are dropped, arrays repeat the key. */
export function buildUrl(baseUrl: string, path: string, query: Record<string, QueryValue> = {}): string {
  const url = new URL(path.replace(/^\//, ""), baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(v));
  }
  return url.toString();
}

const isRawBody = (body: unknown) =>
  typeof body === "string" ||
  (typeof FormData !== "undefined" && body instanceof FormData) ||
  (typeof Blob !== "undefined" && body instanceof Blob) ||
  body instanceof URLSearchParams;

/** Parses a response body by its content type: JSON, text, or nothing for 204/205/empty. */
export async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return undefined;
  const text = await response.text();
  if (text === "") return undefined;
  const type = response.headers.get("content-type") ?? "";
  if (/\bjson\b/i.test(type)) {
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new ApiError("parse", `Invalid JSON from ${response.url || "API"}`, { status: response.status, body: text, cause });
    }
  }
  return text;
}

/** The server's own explanation, when the error body carries one. */
function errorMessage(status: number, body: unknown): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const nested = b.error && typeof b.error === "object" ? (b.error as Record<string, unknown>).message : b.error;
    const msg = b.message ?? nested;
    if (typeof msg === "string" && msg) return msg;
  }
  if (typeof body === "string" && body.length > 0 && body.length < 200) return body;
  return `Request failed with status ${status}`;
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  const doFetch = config.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const sleep = config.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const retryDelayMs = config.retryDelayMs ?? 300;

  async function attempt<T>(method: string, url: string, options: RequestOptions<T>): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json", ...config.headers, ...options.headers };
    const token = await config.getToken?.();
    if (token) headers.Authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (options.body !== undefined) {
      if (isRawBody(options.body)) body = options.body as BodyInit;
      else {
        body = JSON.stringify(options.body);
        headers["Content-Type"] = "application/json";
      }
    }

    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? config.timeoutMs ?? 10_000;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onAbort);

    let response: Response;
    try {
      response = await doFetch(url, { method, headers, body, signal: controller.signal });
    } catch (cause) {
      if (timedOut) throw new ApiError("timeout", `${method} ${url} timed out after ${timeoutMs} ms`, { cause });
      if (options.signal?.aborted) throw cause;
      throw new ApiError("network", `${method} ${url} failed: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onAbort);
    }

    const data = await parseBody(response);
    if (!response.ok) throw new ApiError("http", errorMessage(response.status, data), { status: response.status, body: data });
    if (!options.parse) return data as T;
    try {
      return options.parse(data);
    } catch (cause) {
      throw new ApiError("parse", `Unexpected response from ${method} ${url}: ${cause instanceof Error ? cause.message : String(cause)}`, {
        status: response.status,
        body: data,
        cause,
      });
    }
  }

  async function request<T>(method: string, path: string, options: RequestOptions<T> = {}): Promise<T> {
    const url = buildUrl(config.baseUrl, path, options.query);
    const retries = options.retries ?? config.retries ?? 2;
    for (let i = 0; ; i++) {
      try {
        return await attempt(method.toUpperCase(), url, options);
      } catch (error) {
        if (!(error instanceof ApiError) || !error.retryable || i >= retries) throw error;
        await sleep(retryDelayMs * 2 ** i);
      }
    }
  }

  return {
    request,
    get: (path, options) => request("GET", path, options),
    post: (path, body, options) => request("POST", path, { ...options, body }),
    put: (path, body, options) => request("PUT", path, { ...options, body }),
    patch: (path, body, options) => request("PATCH", path, { ...options, body }),
    delete: (path, options) => request("DELETE", path, options),
  };
}
