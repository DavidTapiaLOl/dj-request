import { describe, expect, it } from 'vitest';
import { resolveMediaUrl } from './api-config';

describe('resolveMediaUrl', () => {
  it('devuelve null para valores vacíos', () => {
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

  it('conserva rutas relativas cuando la API es relativa', () => {
    expect(resolveMediaUrl('/api/profile-photos/abc.jpg', '/api')).toBe(
      '/api/profile-photos/abc.jpg',
    );
  });
});
