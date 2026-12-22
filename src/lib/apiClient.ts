export const apiClient = {
  get: async (url: string) => ({ ok: true, status: 200 }),
  post: async (url: string, data: any) => ({ ok: true, status: 200 }),
  delete: async (url: string) => ({ ok: true, status: 200 }),
  put: async (url: string, data: any) => ({ ok: true, status: 200 }),
  patch: async (url: string, data: any) => ({ ok: true, status: 200 }),
};

export async function apiFetch(url: string, options?: any): Promise<any> {
  return {};
}

export async function getCsrfToken(forceRefresh?: boolean): Promise<string> {
  return '';
}

export function getCachedCsrfExpiry(): number | null {
  return null;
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