export interface AppConfig {
  apiBaseUrl: string;
  isDevelopment: boolean;
  devServerUrl: string | null;
}

export function resolveAppConfig(
  environment: NodeJS.ProcessEnv,
  isPackaged: boolean,
): AppConfig {
  const configuredApiBase = environment['DJ_REQUESTS_API_BASE']?.trim();
  const apiBaseUrl = normalizeApiBase(
    configuredApiBase && configuredApiBase.length > 0
      ? configuredApiBase
      : isPackaged
        ? ''
        : 'http://localhost:5000',
    isPackaged,
  );

  const configuredDevServer = environment['DJ_REQUESTS_DEV_SERVER_URL']?.trim();
  const devServerUrl =
    !isPackaged && configuredDevServer && configuredDevServer.length > 0
      ? normalizeDevServerUrl(configuredDevServer)
      : null;

  return {
    apiBaseUrl,
    isDevelopment: !isPackaged,
    devServerUrl,
  };
}

export function normalizeApiBase(rawValue: string, isPackaged: boolean): string {
  if (rawValue.length === 0) {
    throw new Error(
      'DJ_REQUESTS_API_BASE es obligatorio en una build distribuida y debe usar HTTPS.',
    );
  }

  let url: URL;
  try {
    url = new URL(rawValue);
  } catch {
    throw new Error('DJ_REQUESTS_API_BASE no es una URL válida.');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('DJ_REQUESTS_API_BASE debe usar HTTP o HTTPS.');
  }

  if (url.username.length > 0 || url.password.length > 0) {
    throw new Error('DJ_REQUESTS_API_BASE no debe incluir credenciales.');
  }

  if (url.search.length > 0 || url.hash.length > 0) {
    throw new Error('DJ_REQUESTS_API_BASE no debe incluir consulta ni fragmento.');
  }

  if (isPackaged && url.protocol !== 'https:') {
    throw new Error('Una build distribuida solo puede usar HTTPS.');
  }

  const pathname = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${pathname}`;
}

export function normalizeDevServerUrl(rawValue: string): string {
  let url: URL;
  try {
    url = new URL(rawValue);
  } catch {
    throw new Error('DJ_REQUESTS_DEV_SERVER_URL no es una URL válida.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('DJ_REQUESTS_DEV_SERVER_URL debe usar HTTP o HTTPS.');
  }

  if (url.username.length > 0 || url.password.length > 0) {
    throw new Error('DJ_REQUESTS_DEV_SERVER_URL no debe incluir credenciales.');
  }

  if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
    throw new Error('DJ_REQUESTS_DEV_SERVER_URL debe apuntar a localhost.');
  }

  if (url.search.length > 0 || url.hash.length > 0) {
    throw new Error('DJ_REQUESTS_DEV_SERVER_URL no debe incluir consulta ni fragmento.');
  }

  return url.origin;
}

export function joinApiUrl(baseUrl: string, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}
