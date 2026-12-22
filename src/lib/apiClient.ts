export interface ApiResponse<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  headers?: Record<string, string>;
}

export interface ApiRequestOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeout?: number;
  credentials?: RequestCredentials;
  body?: any;
  method?: string;
}

const DEFAULT_TIMEOUT = 30000;

function buildHeaders(
  base?: Record<string, string>,
  extra?: Record<string, string>,
  hasJsonBody?: boolean
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(base || {}),
    ...(extra || {}),
  };
  if (hasJsonBody && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function serializeBody(data: any): { body: any; hasJsonBody: boolean } {
  if (data === undefined || data === null) {
    return { body: undefined, hasJsonBody: false };
  }
  if (typeof data === 'string') {
    return { body: data, hasJsonBody: false };
  }
  return { body: JSON.stringify(data), hasJsonBody: true };
}

async function parseResponse(response: Response): Promise<any> {
  const contentType = response.headers?.get?.('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      return await response.json();
    } catch {
      return undefined;
    }
  }
  try {
    const text = await response.text();
    if (!text) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } catch {
    return undefined;
  }
}

async function request<T = any>(
  method: string,
  url: string,
  data?: any,
  options?: ApiRequestOptions
): Promise<ApiResponse<T>> {
  const { body, hasJsonBody } = serializeBody(data);
  const headers = buildHeaders(options?.headers, undefined, hasJsonBody);

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  if (controller && timeout > 0) {
    timeoutId = setTimeout(() => controller.abort(), timeout);
  }

  const signal = options?.signal ?? controller?.signal;

  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      signal,
      credentials: options?.credentials,
    });

    const parsed = await parseResponse(response);
    const responseHeaders: Record<string, string> = {};
    response.headers?.forEach?.((value, key) => {
      responseHeaders[key] = value;
    });

    if (!response.ok) {
      const errorMessage =
        (parsed && typeof parsed === 'object' && (parsed.error || parsed.message)) ||
        `Request failed with status ${response.status}`;
      return {
        ok: false,
        status: response.status,
        data: parsed,
        error: String(errorMessage),
        headers: responseHeaders,
      };
    }

    return {
      ok: true,
      status: response.status,
      data: parsed,
      headers: responseHeaders,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      error: isAbort ? 'Request timed out' : err?.message || 'Network error',
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export const apiClient = {
  get: async <T = any>(url: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> =>
    request<T>('GET', url, undefined, options),
  post: async <T = any>(url: string, data?: any, options?: ApiRequestOptions): Promise<ApiResponse<T>> =>
    request<T>('POST', url, data, options),
  delete: async <T = any>(url: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> =>
    request<T>('DELETE', url, undefined, options),
  put: async <T = any>(url: string, data?: any, options?: ApiRequestOptions): Promise<ApiResponse<T>> =>
    request<T>('PUT', url, data, options),
  patch: async <T = any>(url: string, data?: any, options?: ApiRequestOptions): Promise<ApiResponse<T>> =>
    request<T>('PATCH', url, data, options),
};

export async function apiFetch<T = any>(
  url: string,
  options?: ApiRequestOptions
): Promise<ApiResponse<T>> {
  const method = (options?.method || 'GET').toUpperCase();
  const data = options?.body;
  return request<T>(method, url, data, options);
}

let csrfTokenCache: string | null = null;
let csrfExpiryCache: number | null = null;

export async function getCsrfToken(forceRefresh?: boolean): Promise<string> {
  if (!forceRefresh && csrfTokenCache && csrfExpiryCache && Date.now() < csrfExpiryCache) {
    return csrfTokenCache;
  }
  const response = await apiClient.get<{ token?: string; csrfToken?: string }>('/api/csrf-token');
  const token = response?.data?.token || response?.data?.csrfToken || '';
  csrfTokenCache = token;
  csrfExpiryCache = token ? Date.now() + 30 * 60 * 1000 : null;
  return token;
}

export function getCachedCsrfExpiry(): number | null {
  return csrfExpiryCache;
}

export function clearCsrfToken(): void {
  csrfTokenCache = null;
  csrfExpiryCache = null;
}

const DEFAULT_CDN_ORIGIN = 'https://cdn.example.com';

function getCdnOrigin(): string {
  const configured =
    process.env.NEXT_PUBLIC_CDN_URL ||
    process.env.CDN_ASSET_PREFIX ||
    '';
  const trimmed = configured.trim();
  if (!trimmed) {
    return DEFAULT_CDN_ORIGIN;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed.replace(/\/+$/, '');
    }
  } catch {
    // fall through to safe fallback
  }
  return DEFAULT_CDN_ORIGIN;
}

export function getCdnAssetUrl(path: string): string {
  const origin = getCdnOrigin();
  const normalizedPath = String(path ?? '').replace(/^\/+/, '');
  if (!normalizedPath) {
    return origin;
  }
  return `${origin}/${normalizedPath}`;
}

export function getCdnCacheHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'public, max-age=31536000, immutable',
    'CDN-Cache-Control': 'public, max-age=31536000, immutable',
    'Surrogate-Control': 'max-age=31536000',
    Vary: 'Accept-Encoding',
  };
}

export async function invalidateCdnCache(
  paths: string[] = []
): Promise<{ ok: boolean; invalidated: string[] }> {
  const purgeEndpoint =
    process.env.CDN_PURGE_ENDPOINT || process.env.NEXT_PUBLIC_CDN_PURGE_ENDPOINT || '';
  const normalizedPaths = (Array.isArray(paths) ? paths : [])
    .filter((p): p is string => typeof p === 'string' && p.length > 0)
    .map((p) => p.replace(/^\/+/, ''));

  if (!purgeEndpoint) {
    return { ok: true, invalidated: [] };
  }

  try {
    const response = await apiClient.post(purgeEndpoint, {
      paths: normalizedPaths,
    });
    return {
      ok: Boolean(response && response.ok),
      invalidated: normalizedPaths,
    };
  } catch {
    return { ok: false, invalidated: [] };
  }
}