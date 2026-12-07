interface DjRequestsRuntimeConfig {
  apiBaseUrl?: string;
}

declare global {
  interface Window {
    __DJ_REQUESTS_CONFIG__?: DjRequestsRuntimeConfig;
  }
}

const API_PATH = '/api';

export function normalizeApiBase(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value) {
    return API_PATH;
  }

  const withoutTrailingSlash = value.replace(/\/+$/, '');
  if (!withoutTrailingSlash) {
    return API_PATH;
  }

  const withSingleApiPath = withoutTrailingSlash.replace(/(?:\/api)+$/i, API_PATH);
  return /\/api$/i.test(withSingleApiPath)
    ? withSingleApiPath
    : `${withSingleApiPath}${API_PATH}`;
}

export const API_BASE =
  typeof window !== 'undefined'
    ? normalizeApiBase(window.__DJ_REQUESTS_CONFIG__?.apiBaseUrl)
    : API_PATH;

export function buildApiUrl(path: string, base: string = API_BASE): string {
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${normalizeApiBase(base)}${suffix}`;
}

export function resolveMediaUrl(
  url: string | null | undefined,
  base: string = API_BASE,
): string | null {
  if (!url) {
    return null;
  }

  if (/^https?:\/\//i.test(url)) {
    return url;
  }

  if (/^https?:\/\//i.test(base)) {
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return new URL(url, normalizedBase).toString();
  }

  return url;
}
