interface DjRequestsRuntimeConfig {
  apiBaseUrl?: string;
}

declare global {
  interface Window {
    __DJ_REQUESTS_CONFIG__?: DjRequestsRuntimeConfig;
  }
}

function normalizeApiBase(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value) {
    return '/api';
  }

  return value.replace(/\/+$/, '') || '/api';
}

export const API_BASE =
  typeof window !== 'undefined'
    ? normalizeApiBase(window.__DJ_REQUESTS_CONFIG__?.apiBaseUrl)
    : '/api';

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
