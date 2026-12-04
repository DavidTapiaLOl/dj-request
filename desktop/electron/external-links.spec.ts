import { describe, expect, it } from 'vitest';
import { parseAllowedExternalUrl } from './external-links';

describe('parseAllowedExternalUrl', () => {
  it('acepta dominios permitidos y sus subdominios', () => {
    expect(parseAllowedExternalUrl('https://instagram.com/djluna')).toBe(
      'https://instagram.com/djluna',
    );
    expect(parseAllowedExternalUrl('https://www.youtube.com/@djluna')).toBe(
      'https://www.youtube.com/@djluna',
    );
    expect(parseAllowedExternalUrl('https://youtu.be/abc')).toBe('https://youtu.be/abc');
  });

  it('rechaza dominios parecidos o no permitidos', () => {
    expect(() => parseAllowedExternalUrl('https://notinstagram.com/djluna')).toThrow(
      /red social permitida/,
    );
    expect(() => parseAllowedExternalUrl('https://instagram.com.evil.test')).toThrow(
      /red social permitida/,
    );
    expect(() => parseAllowedExternalUrl('https://example.com')).toThrow(
      /red social permitida/,
    );
  });

  it('rechaza esquemas, credenciales, IP y puertos no permitidos', () => {
    expect(() => parseAllowedExternalUrl('javascript:alert(1)')).toThrow(/HTTP o HTTPS/);
    expect(() => parseAllowedExternalUrl('https://user:pass@instagram.com')).toThrow(
      /credenciales/,
    );
    expect(() => parseAllowedExternalUrl('https://127.0.0.1')).toThrow(/dominio permitido/);
    expect(() => parseAllowedExternalUrl('https://instagram.com:8443/a')).toThrow(
      /puerto personalizado/,
    );
  });

  it('rechaza valores que no son cadenas o están vacíos', () => {
    expect(() => parseAllowedExternalUrl(12)).toThrow(/no es válido/);
    expect(() => parseAllowedExternalUrl('   ')).toThrow(/no es válido/);
  });
});
