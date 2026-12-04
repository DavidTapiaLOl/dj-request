import { joinApiUrl } from './config';
import { AdminApiError, sessionExpiredMessage } from './errors';
import { isRecord, isUuid } from './validation';
import type {
  AdminDto,
  DjDetailDto,
  DjEstado,
  DjListItemDto,
  DjPageDto,
  ListDjsQuery,
  LoginInput,
  SessionDto,
  SessionExpiredEvent,
  SocialLinksDto,
} from './types';

type FetchLike = typeof fetch;

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

interface ActiveSession extends Tokens {
  admin: AdminDto;
}

export interface AdminApiClientOptions {
  baseUrl: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  onSessionExpired?: (event: SessionExpiredEvent) => void;
}

interface RequestOptions {
  method?: string;
  body?: string;
  headers?: Record<string, string>;
}

const defaultTimeoutMs = 15_000;

export class AdminApiClient {
  private session: ActiveSession | null = null;
  private generation = 0;
  private refreshInFlight: Promise<void> | null = null;
  private readonly controllers = new Set<AbortController>();
  private readonly fetchImpl: FetchLike;
  private readonly timeoutMs: number;
  private readonly onSessionExpired?: (event: SessionExpiredEvent) => void;

  constructor(private readonly options: AdminApiClientOptions) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
    this.onSessionExpired = options.onSessionExpired;
  }

  getSession(): SessionDto {
    if (this.session === null) {
      return { authenticated: false };
    }

    return {
      authenticated: true,
      admin: { ...this.session.admin },
    };
  }

  async login(input: LoginInput): Promise<AdminDto> {
    const generation = this.generation;

    const response = await this.request('/api/admin/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: input.email, password: input.password }),
      headers: { 'Content-Type': 'application/json' },
    });

    this.assertGeneration(generation);

    if (response.status === 429) {
      throw this.rateLimitedError(response);
    }

    if (response.status === 400) {
      const fieldErrors = await readFieldErrors(response);
      throw new AdminApiError(
        'validation',
        'Revisa los datos introducidos.',
        undefined,
        fieldErrors,
      );
    }

    if (response.status === 401) {
      throw new AdminApiError('invalidCredentials', 'Correo o contraseña incorrectos.');
    }

    if (response.status >= 500) {
      throw new AdminApiError(
        'server',
        'El servidor no está disponible en este momento. Inténtalo de nuevo.',
      );
    }

    if (!response.ok) {
      throw new AdminApiError('unexpected', 'No se pudo iniciar sesión. Inténtalo de nuevo.');
    }

    const tokens = await this.readTokens(response, 'login');
    const admin = await this.requestMe(tokens.accessToken, generation);

    this.assertGeneration(generation);

    this.session = { ...tokens, admin };
    return { ...admin };
  }

  logout(): void {
    this.generation += 1;
    this.session = null;
    this.refreshInFlight = null;
    this.abortActiveRequests();
  }

  async listDjs(query: ListDjsQuery): Promise<DjPageDto> {
    const params = new URLSearchParams({
      page: String(query.page),
      pageSize: String(query.pageSize),
    });

    if (query.search) {
      params.set('search', query.search);
    }

    if (query.estado) {
      params.set('estado', query.estado);
    }

    const { body, response } = await this.authorizedJson(
      `/api/admin/djs?${params.toString()}`,
      'No se pudo cargar el listado de DJs.',
    );
    return parseDjPage(body, this.options.baseUrl, response);
  }

  async getDj(id: string): Promise<DjDetailDto> {
    const { body, response } = await this.authorizedJson(
      `/api/admin/djs/${encodeURIComponent(id)}`,
      'No encontramos el DJ solicitado.',
    );
    return parseDjDetail(body, this.options.baseUrl, response);
  }

  private async requestMe(accessToken: string, generation: number): Promise<AdminDto> {
    const response = await this.request('/api/admin/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    this.assertGeneration(generation);

    if (response.status === 401 || response.status === 403) {
      throw new AdminApiError('sessionExpired', sessionExpiredMessage);
    }

    if (response.status >= 500) {
      throw new AdminApiError(
        'server',
        'El servidor no está disponible en este momento. Inténtalo de nuevo.',
      );
    }

    if (!response.ok) {
      throw new AdminApiError('unexpected', 'No se pudo obtener la cuenta administrativa.');
    }

    return parseAdmin(await readJson(response, 'me'), response);
  }

  private async authorizedJson(
    path: string,
    notFoundMessage: string,
  ): Promise<{ body: unknown; response: Response }> {
    const generation = this.generation;
    if (this.session === null) {
      throw new AdminApiError('sessionExpired', sessionExpiredMessage);
    }

    let response = await this.authorizedRequest(path, generation);

    if (response.status === 401) {
      await this.ensureRefresh(generation);
      this.assertGeneration(generation);

      response = await this.authorizedRequest(path, generation);
      this.assertGeneration(generation);

      if (response.status === 401) {
        this.expireSession(generation);
        throw new AdminApiError('sessionExpired', sessionExpiredMessage);
      }
    }

    if (response.status === 403) {
      this.expireSession(generation);
      throw new AdminApiError('sessionExpired', sessionExpiredMessage);
    }

    if (response.status === 429) {
      throw this.rateLimitedError(response);
    }

    if (response.status === 404) {
      throw new AdminApiError('notFound', notFoundMessage);
    }

    if (response.status >= 500) {
      throw new AdminApiError(
        'server',
        'El servidor no está disponible en este momento. Inténtalo de nuevo.',
      );
    }

    if (!response.ok) {
      throw new AdminApiError('unexpected', 'No se pudo completar la operación.');
    }

    const body = await readJson(response, 'admin-read');
    this.assertGeneration(generation);
    return { body, response };
  }

  private async authorizedRequest(path: string, generation: number): Promise<Response> {
    const current = this.session;
    if (current === null || this.generation !== generation) {
      throw new AdminApiError('sessionEnded', 'La sesión se cerró.');
    }

    return this.request(path, {
      headers: { Authorization: `Bearer ${current.accessToken}` },
    });
  }

  private async ensureRefresh(generation: number): Promise<void> {
    if (this.generation !== generation || this.session === null) {
      throw new AdminApiError('sessionEnded', 'La sesión se cerró.');
    }

    if (this.refreshInFlight !== null) {
      return this.refreshInFlight;
    }

    const session = this.session;
    const refreshPromise = this.performRefresh(session.refreshToken, generation).finally(() => {
      if (this.refreshInFlight === refreshPromise) {
        this.refreshInFlight = null;
      }
    });

    this.refreshInFlight = refreshPromise;
    return refreshPromise;
  }

  private async performRefresh(refreshToken: string, generation: number): Promise<void> {
    const response = await this.request('/api/admin/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
      headers: { 'Content-Type': 'application/json' },
    });

    this.assertGeneration(generation);

    if (response.status === 429) {
      throw this.rateLimitedError(response);
    }

    if (response.status === 401) {
      this.expireSession(generation);
      throw new AdminApiError('sessionExpired', sessionExpiredMessage);
    }

    if (response.status >= 500) {
      throw new AdminApiError(
        'server',
        'El servidor no está disponible en este momento. Inténtalo de nuevo.',
      );
    }

    if (!response.ok) {
      throw new AdminApiError('unexpected', 'No se pudo renovar la sesión.');
    }

    const tokens = await this.readTokens(response, 'refresh');
    this.assertGeneration(generation);

    if (this.session === null) {
      throw new AdminApiError('sessionEnded', 'La sesión se cerró.');
    }

    this.session = { ...this.session, ...tokens };
  }

  private async request(path: string, options: RequestOptions): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.timeoutMs);

    this.controllers.add(controller);

    try {
      return await this.fetchImpl(joinApiUrl(this.options.baseUrl, path), {
        method: options.method ?? 'GET',
        body: options.body,
        headers: {
          Accept: 'application/json',
          ...options.headers,
        },
        signal: controller.signal,
      });
    } catch (error) {
      if (timedOut) {
        throw new AdminApiError(
          'network',
          'La conexión tardó demasiado. Revisa tu conexión e inténtalo de nuevo.',
        );
      }

      if (isAbortError(error)) {
        throw new AdminApiError('sessionEnded', 'La sesión se cerró.');
      }

      throw new AdminApiError(
        'network',
        'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      );
    } finally {
      clearTimeout(timeout);
      this.controllers.delete(controller);
    }
  }

  private async readTokens(response: Response, operation: string): Promise<Tokens> {
    const body = await readJson(response, operation);
    if (!isRecord(body)) {
      throw invalidResponse(operation, response, describeShape(body));
    }

    const accessToken = body['accessToken'];
    const refreshToken = body['refreshToken'];

    if (
      typeof accessToken !== 'string' ||
      accessToken.length === 0 ||
      typeof refreshToken !== 'string' ||
      refreshToken.length === 0
    ) {
      throw invalidResponse(operation, response, describeFields(body, ['accessToken', 'refreshToken']));
    }

    return { accessToken, refreshToken };
  }

  private rateLimitedError(response: Response): AdminApiError {
    const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'));
    return new AdminApiError(
      'rateLimited',
      'Demasiadas solicitudes. Inténtalo de nuevo más tarde.',
      retryAfterSeconds,
    );
  }

  private expireSession(generation: number): void {
    if (this.generation !== generation) {
      return;
    }

    this.generation += 1;
    this.session = null;
    this.refreshInFlight = null;
    this.abortActiveRequests();
    this.onSessionExpired?.({ message: sessionExpiredMessage });
  }

  private abortActiveRequests(): void {
    for (const controller of this.controllers) {
      controller.abort();
    }
    this.controllers.clear();
  }

  private assertGeneration(generation: number): void {
    if (this.generation !== generation) {
      throw new AdminApiError('sessionEnded', 'La sesión se cerró.');
    }
  }
}

async function readJson(response: Response, operation: string): Promise<unknown> {
  const text = await response.text();
  if (text.length === 0) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw invalidResponse(operation, response, `json-parse-error (content-type=${contentType(response)})`);
  }
}

async function readFieldErrors(response: Response): Promise<Record<string, string[]> | undefined> {
  let body: unknown;
  try {
    body = await readJson(response, 'validation-errors');
  } catch {
    return undefined;
  }

  if (!isRecord(body) || !isRecord(body['errors'])) {
    return undefined;
  }

  const result: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(body['errors'])) {
    if (Array.isArray(messages) && messages.every((message) => typeof message === 'string')) {
      result[field] = messages;
    }
  }

  return Object.keys(result).length === 0 ? undefined : result;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (value === null) {
    return undefined;
  }

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds);
  }

  const date = Date.parse(value);
  if (!Number.isNaN(date)) {
    return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  }

  return undefined;
}

function isAbortError(error: unknown): boolean {
  return (
    (typeof DOMException !== 'undefined' &&
      error instanceof DOMException &&
      error.name === 'AbortError') ||
    (isRecord(error) && error['name'] === 'AbortError')
  );
}

function parseAdmin(value: unknown, response?: Response): AdminDto {
  if (!isRecord(value)) {
    throw invalidResponse('me', response, describeShape(value));
  }

  const id = value['id'];
  const name = value['name'];
  const email = value['email'];

  if (!isUuid(id) || typeof name !== 'string' || name.length === 0 || typeof email !== 'string') {
    throw invalidResponse('me', response, describeFields(value, ['id', 'name', 'email']));
  }

  return { id, name, email };
}

function parseDjPage(value: unknown, baseUrl: string, response?: Response): DjPageDto {
  if (!isRecord(value)) {
    throw invalidResponse('list', response, describeShape(value));
  }

  const items = value['items'];
  const page = value['page'];
  const pageSize = value['pageSize'];
  const totalCount = value['totalCount'];
  const hasMore = value['hasMore'];

  if (
    !Array.isArray(items) ||
    !Number.isInteger(page) ||
    !Number.isInteger(pageSize) ||
    !Number.isInteger(totalCount) ||
    typeof hasMore !== 'boolean'
  ) {
    throw invalidResponse(
      'list',
      response,
      describeFields(value, ['items', 'page', 'pageSize', 'totalCount', 'hasMore']),
    );
  }

  return {
    items: items.map((item) => parseDjListItem(item, response)),
    page: page as number,
    pageSize: pageSize as number,
    totalCount: totalCount as number,
    hasMore,
  };
}

function parseDjListItem(value: unknown, response?: Response): DjListItemDto {
  if (!isRecord(value)) {
    throw invalidResponse('list-item', response, describeShape(value));
  }

  const id = value['id'];
  const email = value['email'];
  const artistName = value['artistName'];
  const estado = value['estado'];
  const createdAt = value['createdAt'];

  if (
    !isUuid(id) ||
    typeof email !== 'string' ||
    typeof artistName !== 'string' ||
    !isEstado(estado) ||
    typeof createdAt !== 'string' ||
    Number.isNaN(Date.parse(createdAt))
  ) {
    throw invalidResponse(
      'list-item',
      response,
      describeFields(value, ['id', 'email', 'artistName', 'estado', 'createdAt']),
    );
  }

  return { id, email, artistName, estado, createdAt };
}

function parseDjDetail(value: unknown, baseUrl: string, response?: Response): DjDetailDto {
  const item = parseDjListItem(value, response);
  if (!isRecord(value)) {
    throw invalidResponse('detail', response, describeShape(value));
  }

  const description = value['description'];
  const startYear = value['startYear'];
  const photoUrl = value['photoUrl'];
  const socialLinks = value['socialLinks'];

  if (
    (description !== null && typeof description !== 'string') ||
    (startYear !== null && !Number.isInteger(startYear)) ||
    (photoUrl !== null && typeof photoUrl !== 'string') ||
    !isRecord(socialLinks)
  ) {
    throw invalidResponse(
      'detail',
      response,
      describeFields(value, ['description', 'startYear', 'photoUrl', 'socialLinks']),
    );
  }

  return {
    ...item,
    description,
    startYear: startYear as number | null,
    photoUrl: normalizePhotoUrl(photoUrl, baseUrl),
    socialLinks: parseSocialLinks(socialLinks, response),
  };
}

function parseSocialLinks(
  value: Record<string, unknown>,
  response?: Response,
): SocialLinksDto {
  const read = (key: string): string | null => {
    const candidate = value[key];
    if (candidate === null || candidate === undefined) {
      return null;
    }

    if (typeof candidate !== 'string') {
      throw invalidResponse(
        'detail-social-links',
        response,
        `${key}:${describeType(candidate)}`,
      );
    }

    return candidate;
  };

  return {
    instagram: read('instagram'),
    facebook: read('facebook'),
    tiktok: read('tiktok'),
    youtube: read('youtube'),
    soundcloud: read('soundcloud'),
  };
}

function invalidResponse(operation: string, response: Response | undefined, reason: string): AdminApiError {
  const status = response ? response.status : 'no-response';
  const type = response ? contentType(response) : 'no-content-type';
  return new AdminApiError(
    'invalidResponse',
    'La respuesta del servidor no es válida.',
    undefined,
    undefined,
    `${operation} status=${status} content-type=${type} ${reason}`,
  );
}

function contentType(response: Response): string {
  return response.headers.get('content-type') ?? 'none';
}

function describeShape(value: unknown): string {
  if (Array.isArray(value)) {
    return `shape=array length=${value.length}`;
  }

  if (isRecord(value)) {
    return `shape=object keys=${Object.keys(value).sort().join(',')}`;
  }

  return `shape=${describeType(value)}`;
}

function describeFields(value: Record<string, unknown>, fields: string[]): string {
  return `fields=${fields.map((field) => `${field}:${describeType(value[field])}`).join(',')}`;
}

function describeType(value: unknown): string {
  if (value === null) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return 'array';
  }

  return typeof value;
}

function normalizePhotoUrl(value: string | null, baseUrl: string): string | null {
  if (value === null || value.length === 0) {
    return null;
  }

  let resolved: URL;
  let base: URL;
  try {
    base = new URL(`${baseUrl}/`);
    resolved = new URL(value, base);
  } catch {
    return null;
  }

  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    return null;
  }

  if (resolved.origin !== base.origin) {
    return null;
  }

  return resolved.href;
}

function isEstado(value: unknown): value is DjEstado {
  return value === 'activo' || value === 'suspendido';
}
