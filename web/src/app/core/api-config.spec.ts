import { describe, expect, it } from 'vitest';
import { buildApiUrl, normalizeApiBase, resolveMediaUrl } from './api-config';

describe('normalizeApiBase', () => {
  it('usa /api por defecto', () => {
    expect(normalizeApiBase(undefined)).toBe('/api');
    expect(normalizeApiBase('')).toBe('/api');
    expect(normalizeApiBase('   ')).toBe('/api');
  });

  it('anade /api a un origen sin ruta', () => {
    expect(normalizeApiBase('https://dj-requests-api.onrender.com')).toBe(
      'https://dj-requests-api.onrender.com/api',
    );
  });

  it('conserva /api exactamente una vez', () => {
    expect(normalizeApiBase('https://dj-requests-api.onrender.com/api')).toBe(
      'https://dj-requests-api.onrender.com/api',
    );
    expect(normalizeApiBase('https://dj-requests-api.onrender.com/api/')).toBe(
      'https://dj-requests-api.onrender.com/api',
    );
    expect(
      normalizeApiBase('https://dj-requests-api.onrender.com/api/api'),
    ).toBe('https://dj-requests-api.onrender.com/api');
  });

  it('acepta la base relativa /api', () => {
    expect(normalizeApiBase('/api')).toBe('/api');
    expect(normalizeApiBase('/api/')).toBe('/api');
  });
});

describe('buildApiUrl', () => {
  it('compone endpoints relativos con /api', () => {
    expect(buildApiUrl('/guest-sessions', '/api')).toBe('/api/guest-sessions');
  });

  it('compone endpoints absolutos con /api exactamente una vez', () => {
    const url = buildApiUrl(
      '/guest-sessions',
      'https://dj-requests-api.onrender.com/api',
    );

    expect(url).toBe(
      'https://dj-requests-api.onrender.com/api/guest-sessions',
    );
    expect(url.match(/\/api\//g) ?? []).toHaveLength(1);
    expect(
      buildApiUrl(
        '/guest-sessions',
        'https://dj-requests-api.onrender.com/api/api/',
      ),
    ).toBe('https://dj-requests-api.onrender.com/api/guest-sessions');
  });

  it('corrige un origen sin /api antes de concatenar el endpoint', () => {
    expect(
      buildApiUrl(
        '/guest-sessions',
        'https://dj-requests-api.onrender.com',
      ),
    ).toBe('https://dj-requests-api.onrender.com/api/guest-sessions');
  });

  it('no duplica la barra si el endpoint no empieza por /', () => {
    expect(buildApiUrl('generos', '/api')).toBe('/api/generos');
  });
});

describe('resolveMediaUrl', () => {
  it('devuelve null para valores vacios', () => {
    expect(resolveMediaUrl(null)).toBeNull();
    expect(resolveMediaUrl(undefined)).toBeNull();
    expect(resolveMediaUrl('')).toBeNull();
  });

  it('conserva URLs absolutas', () => {
    expect(resolveMediaUrl('https://cdn.example.com/photo.jpg')).toBe(
      'https://cdn.example.com/photo.jpg',
    );
  });

  it('resuelve una ruta relativa contra una API absoluta', () => {
    expect(
      resolveMediaUrl(
        '/api/profile-photos/abc.jpg',
        'https://api.example.com/api',
      ),
    ).toBe('https://api.example.com/api/profile-photos/abc.jpg');
  });

  it('resuelve la foto del backend sin duplicar /api', () => {
    const url = resolveMediaUrl(
      '/api/profile-photos/abc.jpg',
      'https://dj-requests-api.onrender.com/api',
    );

    expect(url).toBe(
      'https://dj-requests-api.onrender.com/api/profile-photos/abc.jpg',
    );
    expect(url?.match(/\/api\//g) ?? []).toHaveLength(1);
  });

  it('conserva rutas relativas cuando la API es relativa', () => {
    expect(resolveMediaUrl('/api/profile-photos/abc.jpg', '/api')).toBe(
      '/api/profile-photos/abc.jpg',
    );
  });
});
