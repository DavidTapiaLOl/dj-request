import { pathToFileURL } from 'node:url';
import { AdminApiError } from './errors';
import type {
  DjEstado,
  ListDjsQuery,
  LoginInput,
  TrustedRendererLocation,
} from './types';

// Acepta UUID textual RFC 9562 (incluye v7 generada por Npgsql) sin restringir versión.
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && uuidPattern.test(value);
}

export function parseLoginInput(value: unknown): LoginInput {
  if (!isRecord(value)) {
    throw new AdminApiError('validation', 'Revisa los datos introducidos.');
  }

  const email = value['email'];
  const password = value['password'];

  if (typeof email !== 'string') {
    throw new AdminApiError('validation', 'El correo electrónico es obligatorio.');
  }

  if (typeof password !== 'string') {
    throw new AdminApiError('validation', 'La contraseña es obligatoria.');
  }

  const trimmedEmail = email.trim();
  if (trimmedEmail.length === 0) {
    throw new AdminApiError('validation', 'El correo electrónico es obligatorio.');
  }

  if (trimmedEmail.length > 256) {
    throw new AdminApiError(
      'validation',
      'El correo electrónico no puede superar los 256 caracteres.',
    );
  }

  if (password.length === 0) {
    throw new AdminApiError('validation', 'La contraseña es obligatoria.');
  }

  if (password.length > 4096) {
    throw new AdminApiError('validation', 'La contraseña no es válida.');
  }

  return { email: trimmedEmail, password };
}

export function parseListDjsQuery(value: unknown): ListDjsQuery {
  if (!isRecord(value)) {
    throw new AdminApiError('validation', 'La consulta de DJs no es válida.');
  }

  const page = value['page'];
  const pageSize = value['pageSize'];
  const search = value['search'];
  const estado = value['estado'];

  if (!Number.isInteger(page) || (page as number) < 1) {
    throw new AdminApiError('validation', 'La página no es válida.');
  }

  if (!Number.isInteger(pageSize) || (pageSize as number) < 1 || (pageSize as number) > 100) {
    throw new AdminApiError('validation', 'El tamaño de página no es válido.');
  }

  let normalizedSearch: string | undefined;
  if (search !== undefined && search !== null) {
    if (typeof search !== 'string') {
      throw new AdminApiError('validation', 'La búsqueda no es válida.');
    }

    const trimmed = search.trim();
    if (trimmed.length > 100) {
      throw new AdminApiError(
        'validation',
        'La búsqueda no puede superar los 100 caracteres.',
      );
    }

    normalizedSearch = trimmed.length === 0 ? undefined : trimmed;
  }

  let normalizedEstado: DjEstado | undefined;
  if (estado !== undefined && estado !== null && estado !== '') {
    if (estado !== 'activo' && estado !== 'suspendido') {
      throw new AdminApiError('validation', 'El filtro de estado no es válido.');
    }

    normalizedEstado = estado;
  }

  return {
    page: page as number,
    pageSize: pageSize as number,
    ...(normalizedSearch === undefined ? {} : { search: normalizedSearch }),
    ...(normalizedEstado === undefined ? {} : { estado: normalizedEstado }),
  };
}

export function parseDjId(value: unknown): string {
  if (!isUuid(value)) {
    throw new AdminApiError('validation', 'El identificador del DJ no es válido.');
  }

  return value;
}

export function isTrustedRendererUrl(
  candidateUrl: string,
  trusted: TrustedRendererLocation,
): boolean {
  let candidate: URL;
  try {
    candidate = new URL(candidateUrl);
  } catch {
    return false;
  }

  if (candidate.username.length > 0 || candidate.password.length > 0) {
    return false;
  }

  if (trusted.devServerUrl) {
    let devServer: URL;
    try {
      devServer = new URL(trusted.devServerUrl);
    } catch {
      return false;
    }

    return (
      (candidate.protocol === 'http:' || candidate.protocol === 'https:') &&
      candidate.origin === devServer.origin
    );
  }

  let expected: URL;
  try {
    expected = new URL(pathToFileURL(trusted.productionIndexPath).href);
  } catch {
    return false;
  }

  if (candidate.protocol !== 'file:' || candidate.host !== '' || candidate.search !== '') {
    return false;
  }

  const candidatePath = normalizeFilePath(candidate.pathname);
  const expectedPath = normalizeFilePath(expected.pathname);
  const expectedDirectoryPath = expectedPath.endsWith('/index.html')
    ? expectedPath.slice(0, -'/index.html'.length) + '/'
    : null;

  return candidatePath === expectedPath || candidatePath === expectedDirectoryPath;
}

function normalizeFilePath(pathname: string): string {
  return pathname.replace(/\\/g, '/').toLowerCase();
}
