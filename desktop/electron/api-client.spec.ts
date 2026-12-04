import { describe, expect, it, vi } from 'vitest';
import { AdminApiClient } from './api-client';
import type { AdminDto, DjDetailDto, DjPageDto } from './types';

const ADMIN: AdminDto = {
  id: '01917bbe-d973-7beb-a813-106fcb4eff98',
  name: 'Administradora',
  email: 'admin@example.com',
};

const DJ_ID = '01917bbe-d973-71d4-8e24-1e7998f7fce7';

const DJ_ITEM = {
  id: DJ_ID,
  email: 'luna@example.com',
  artistName: 'DJ Luna',
  estado: 'activo' as const,
  createdAt: '2026-01-10T12:00:00Z',
};

const DETAIL: DjDetailDto = {
  ...DJ_ITEM,
  description: 'House y disco.',
  startYear: 2019,
  photoUrl: '/uploads/luna.jpg',
  socialLinks: {
    instagram: 'https://instagram.com/djluna',
    facebook: null,
    tiktok: null,
    youtube: null,
    soundcloud: null,
  },
};

function jsonResponse(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function tokenResponse(accessToken: string, refreshToken: string): Response {
  return jsonResponse({
    tokenType: 'Bearer',
    accessToken,
    expiresIn: 900,
    refreshToken,
  });
}

function createClient(
  fetchMock: (input: string | URL | Request, init?: RequestInit) => Promise<Response>,
  onSessionExpired?: () => void,
): AdminApiClient {
  return new AdminApiClient({
    baseUrl: 'http://localhost:5000',
    fetchImpl: fetchMock as unknown as typeof fetch,
    onSessionExpired,
  });
}

describe('AdminApiClient', () => {
  it('inicia sesión y consulta la cuenta administrativa', async () => {
    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
        const url = String(input);

        if (url.endsWith('/api/admin/auth/login')) {
          expect(init?.method).toBe('POST');
          return tokenResponse('access-1', 'refresh-1');
        }

        if (url.endsWith('/api/admin/auth/me')) {
          expect(new Headers(init?.headers).get('authorization')).toBe('Bearer access-1');
          return jsonResponse(ADMIN);
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock);
    const admin = await client.login({ email: 'admin@example.com', password: 'secreto' });

    expect(admin).toEqual(ADMIN);
    expect(client.getSession()).toEqual({ authenticated: true, admin: ADMIN });
  });

  it('comparte una sola renovación y reintenta cada consulta una vez', async () => {
    let djsCalls = 0;
    let refreshCalls = 0;
    const page: DjPageDto = {
      items: [DJ_ITEM],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
    };

    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
        const url = String(input);

        if (url.endsWith('/api/admin/auth/login')) {
          return tokenResponse('access-1', 'refresh-1');
        }

        if (url.endsWith('/api/admin/auth/me')) {
          return jsonResponse(ADMIN);
        }

        if (url.endsWith('/api/admin/auth/refresh')) {
          refreshCalls += 1;
          return tokenResponse('access-2', 'refresh-2');
        }

        if (url.includes('/api/admin/djs?')) {
          djsCalls += 1;
          const auth = new Headers(init?.headers).get('authorization');
          return auth === 'Bearer access-1'
            ? new Response(null, { status: 401 })
            : jsonResponse(page);
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock);
    await client.login({ email: 'admin@example.com', password: 'secreto' });

    const [first, second] = await Promise.all([
      client.listDjs({ page: 1, pageSize: 20, search: 'luna', estado: 'activo' }),
      client.listDjs({ page: 1, pageSize: 20 }),
    ]);

    expect(first.items).toHaveLength(1);
    expect(second.totalCount).toBe(1);
    expect(refreshCalls).toBe(1);
    expect(djsCalls).toBe(4);
  });

  it('cierra la sesión y avisa cuando el reintento sigue sin autorización', async () => {
    const onSessionExpired = vi.fn();

    const fetchMock = vi.fn(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);

        if (url.endsWith('/api/admin/auth/login')) {
          return tokenResponse('access-1', 'refresh-1');
        }

        if (url.endsWith('/api/admin/auth/me')) {
          return jsonResponse(ADMIN);
        }

        if (url.endsWith('/api/admin/auth/refresh')) {
          return tokenResponse('access-2', 'refresh-2');
        }

        if (url.includes('/api/admin/djs?')) {
          return new Response(null, { status: 401 });
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock, onSessionExpired);
    await client.login({ email: 'admin@example.com', password: 'secreto' });

    await expect(client.listDjs({ page: 1, pageSize: 20 })).rejects.toMatchObject({
      code: 'sessionExpired',
    });

    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(client.getSession()).toEqual({ authenticated: false });
  });

  it('ignora una respuesta de login que llega después del logout', async () => {
    let resolveLogin: (response: Response) => void = () => undefined;
    const pendingLogin = new Promise<Response>((resolve) => {
      resolveLogin = resolve;
    });

    const fetchMock = vi.fn(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);
        if (url.endsWith('/api/admin/auth/login')) {
          return pendingLogin;
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock);
    const loginPromise = client.login({
      email: 'admin@example.com',
      password: 'secreto',
    });

    client.logout();
    resolveLogin(tokenResponse('access-1', 'refresh-1'));

    await expect(loginPromise).rejects.toMatchObject({ code: 'sessionEnded' });
    expect(client.getSession()).toEqual({ authenticated: false });
  });

  it('resuelve la foto contra el origen de la API', async () => {
    const fetchMock = vi.fn(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);

        if (url.endsWith('/api/admin/auth/login')) {
          return tokenResponse('access-1', 'refresh-1');
        }

        if (url.endsWith('/api/admin/auth/me')) {
          return jsonResponse(ADMIN);
        }

        if (url.endsWith(`/api/admin/djs/${DJ_ID}`)) {
          return jsonResponse(DETAIL);
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock);
    await client.login({ email: 'admin@example.com', password: 'secreto' });

    const detail = await client.getDj(DJ_ID);

    expect(detail.photoUrl).toBe('http://localhost:5000/uploads/luna.jpg');
    expect(detail.socialLinks.instagram).toBe('https://instagram.com/djluna');
  });

  it('expone Retry-After en los errores de límite de solicitudes', async () => {
    const fetchMock = vi.fn(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);

        if (url.endsWith('/api/admin/auth/login')) {
          return tokenResponse('access-1', 'refresh-1');
        }

        if (url.endsWith('/api/admin/auth/me')) {
          return jsonResponse(ADMIN);
        }

        if (url.includes('/api/admin/djs?')) {
          return new Response(null, {
            status: 429,
            headers: { 'Retry-After': '3' },
          });
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock);
    await client.login({ email: 'admin@example.com', password: 'secreto' });

    await expect(client.listDjs({ page: 1, pageSize: 20 })).rejects.toMatchObject({
      code: 'rateLimited',
      retryAfterSeconds: 3,
    });
  });

  it('acepta contratos reales con UUIDv7 en login, me, listado y detalle', async () => {
    const page = {
      items: [DJ_ITEM],
      page: 1,
      pageSize: 20,
      totalCount: 1,
      hasMore: false,
    };

    const fetchMock = vi.fn(
      async (input: string | URL | Request): Promise<Response> => {
        const url = String(input);

        if (url.endsWith('/api/admin/auth/login')) {
          return tokenResponse('access-v7', 'refresh-v7');
        }

        if (url.endsWith('/api/admin/auth/me')) {
          return jsonResponse(ADMIN);
        }

        if (url.includes('/api/admin/djs?')) {
          return jsonResponse(page);
        }

        if (url.endsWith(`/api/admin/djs/${DJ_ID}`)) {
          return jsonResponse(DETAIL);
        }

        throw new Error(`URL inesperada: ${url}`);
      },
    );

    const client = createClient(fetchMock);
    await expect(client.login({ email: ADMIN.email, password: 'secreto' })).resolves.toEqual(ADMIN);
    await expect(client.listDjs({ page: 1, pageSize: 20 })).resolves.toMatchObject({ totalCount: 1 });
    await expect(client.getDj(DJ_ID)).resolves.toMatchObject({ id: DJ_ID });
  });

  it('marca invalidResponse si el login devuelve 200 con JSON vacío o inválido', async () => {
    const emptyClient = createClient(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/admin/auth/login')) {
        return new Response('', { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      throw new Error(`URL inesperada: ${url}`);
    });
    await expect(emptyClient.login({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({
      code: 'invalidResponse',
    });

    const malformedClient = createClient(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/admin/auth/login')) {
        return new Response('{', { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      throw new Error(`URL inesperada: ${url}`);
    });
    await expect(malformedClient.login({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({
      code: 'invalidResponse',
    });
  });

  it('marca invalidResponse si /me devuelve estructura inesperada', async () => {
    const client = createClient(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/admin/auth/login')) {
        return tokenResponse('access-1', 'refresh-1');
      }
      if (url.endsWith('/api/admin/auth/me')) {
        return jsonResponse({ id: ADMIN.id, email: ADMIN.email });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await expect(client.login({ email: 'a@b.c', password: 'x' })).rejects.toMatchObject({
      code: 'invalidResponse',
    });
  });

  it('marca invalidResponse si el listado devuelve estructura inesperada', async () => {
    const client = createClient(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/admin/auth/login')) {
        return tokenResponse('access-1', 'refresh-1');
      }
      if (url.endsWith('/api/admin/auth/me')) {
        return jsonResponse(ADMIN);
      }
      if (url.includes('/api/admin/djs?')) {
        return jsonResponse({ items: [], page: 1, pageSize: 20, totalCount: 0 });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    await client.login({ email: 'a@b.c', password: 'x' });
    await expect(client.listDjs({ page: 1, pageSize: 20 })).rejects.toMatchObject({
      code: 'invalidResponse',
    });
  });

  it('no expone secretos en el diagnóstico de invalidResponse', async () => {
    const { AdminApiError } = await import('./errors');
    const client = createClient(async (input) => {
      const url = String(input);
      if (url.endsWith('/api/admin/auth/login')) {
        return jsonResponse({ accessToken: 'secret-access', refreshToken: 'secret-refresh' });
      }
      throw new Error(`URL inesperada: ${url}`);
    });

    try {
      await client.login({ email: 'a@b.c', password: 'super-secret' });
      throw new Error('Debió fallar');
    } catch (error) {
      expect(error).toBeInstanceOf(AdminApiError);
      const diagnostic = (error as InstanceType<typeof AdminApiError>).diagnostic ?? '';
      expect(diagnostic).not.toContain('secret-access');
      expect(diagnostic).not.toContain('secret-refresh');
      expect(diagnostic).not.toContain('super-secret');
    }
  });
});
