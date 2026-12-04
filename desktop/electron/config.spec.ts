import { describe, expect, it } from 'vitest';
import { joinApiUrl, normalizeApiBase, resolveAppConfig } from './config';

describe('resolveAppConfig', () => {
  it('usa la API local y sin dev server en desarrollo por defecto', () => {
    expect(resolveAppConfig({}, false)).toEqual({
      apiBaseUrl: 'http://localhost:5000',
      isDevelopment: true,
      devServerUrl: null,
    });
  });

  it('normaliza la URL base y el servidor de desarrollo', () => {
    const config = resolveAppConfig(
      {
        DJ_REQUESTS_API_BASE: 'https://api.example.com/',
        DJ_REQUESTS_DEV_SERVER_URL: 'http://localhost:4200/',
      },
      false,
    );

    expect(config.apiBaseUrl).toBe('https://api.example.com');
    expect(config.devServerUrl).toBe('http://localhost:4200');
  });

  it('exige HTTPS en una build distribuida', () => {
    expect(() =>
      resolveAppConfig({ DJ_REQUESTS_API_BASE: 'http://api.example.com' }, true),
    ).toThrow(/HTTPS/);

    expect(() => resolveAppConfig({}, true)).toThrow(/obligatorio/);
  });

  it('rechaza credenciales, consulta y fragmento en la API', () => {
    expect(() => normalizeApiBase('https://user:pass@example.com', false)).toThrow(
      /credenciales/,
    );
    expect(() => normalizeApiBase('https://example.com?x=1', false)).toThrow(/consulta/);
    expect(() => normalizeApiBase('https://example.com#x', false)).toThrow(/fragmento/);
  });

  it('solo acepta localhost como servidor de desarrollo', () => {
    expect(() =>
      resolveAppConfig(
        { DJ_REQUESTS_DEV_SERVER_URL: 'https://example.com' },
        false,
      ),
    ).toThrow(/localhost/);
  });

  it('une rutas respetando la barra inicial', () => {
    expect(joinApiUrl('https://api.example.com', '/api/admin/djs')).toBe(
      'https://api.example.com/api/admin/djs',
    );
    expect(joinApiUrl('https://api.example.com/base', 'api')).toBe(
      'https://api.example.com/base/api',
    );
  });
});
