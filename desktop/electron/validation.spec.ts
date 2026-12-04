import { describe, expect, it } from 'vitest';
import {
  isTrustedRendererUrl,
  parseDjId,
  parseListDjsQuery,
  parseLoginInput,
} from './validation';

describe('parseLoginInput', () => {
  it('recorta el correo y conserva la contraseña', () => {
    expect(parseLoginInput({ email: '  admin@example.com ', password: ' secreto ' })).toEqual({
      email: 'admin@example.com',
      password: ' secreto ',
    });
  });

  it('rechaza correo y contraseña vacíos', () => {
    expect(() => parseLoginInput({ email: ' ', password: 'x' })).toThrow(
      /correo electrónico es obligatorio/,
    );
    expect(() => parseLoginInput({ email: 'a@b.c', password: '' })).toThrow(
      /contraseña es obligatoria/,
    );
  });
});

describe('parseListDjsQuery', () => {
  it('normaliza búsqueda y filtro', () => {
    expect(
      parseListDjsQuery({ page: 2, pageSize: 20, search: '  luna  ', estado: 'activo' }),
    ).toEqual({ page: 2, pageSize: 20, search: 'luna', estado: 'activo' });
  });

  it('descarta valores vacíos y valida límites', () => {
    expect(parseListDjsQuery({ page: 1, pageSize: 10, search: ' ', estado: '' })).toEqual({
      page: 1,
      pageSize: 10,
    });
    expect(() => parseListDjsQuery({ page: 0, pageSize: 10 })).toThrow(/página/);
    expect(() => parseListDjsQuery({ page: 1, pageSize: 101 })).toThrow(/tamaño/);
    expect(() =>
      parseListDjsQuery({ page: 1, pageSize: 10, search: 'x'.repeat(101) }),
    ).toThrow(/100 caracteres/);
    expect(() => parseListDjsQuery({ page: 1, pageSize: 10, estado: 'otro' })).toThrow(
      /estado/,
    );
  });
});

describe('parseDjId', () => {
  it('acepta UUID v4 y v7 y rechaza otros valores', () => {
    expect(parseDjId('11111111-1111-4111-8111-111111111111')).toBe(
      '11111111-1111-4111-8111-111111111111',
    );
    expect(parseDjId('01917bbe-d973-7beb-a813-106fcb4eff98')).toBe(
      '01917bbe-d973-7beb-a813-106fcb4eff98',
    );
    expect(() => parseDjId('no-es-uuid')).toThrow(/identificador/);
    expect(() => parseDjId('01917bbe-d973-7beb-a813')).toThrow(/identificador/);
  });
});

describe('isTrustedRendererUrl', () => {
  it('permite el origen del servidor de desarrollo', () => {
    const trusted = { devServerUrl: 'http://localhost:4200', productionIndexPath: '' };

    expect(isTrustedRendererUrl('http://localhost:4200/#/djs', trusted)).toBe(true);
    expect(isTrustedRendererUrl('http://localhost:4201/', trusted)).toBe(false);
    expect(isTrustedRendererUrl('http://user:pass@localhost:4200/', trusted)).toBe(false);
  });

  it('permite solo el index de producción, su hash y la ruta de directorio del router hash', () => {
    const trusted = {
      devServerUrl: null,
      productionIndexPath: 'C:\\app\\dist\\index.html',
    };

    expect(isTrustedRendererUrl('file:///C:/app/dist/index.html', trusted)).toBe(true);
    expect(isTrustedRendererUrl('file:///C:/app/dist/index.html#/djs/1', trusted)).toBe(true);
    expect(isTrustedRendererUrl('file:///C:/app/dist/#/login', trusted)).toBe(true);
    expect(isTrustedRendererUrl('file:///C:/app/dist/', trusted)).toBe(true);
    expect(isTrustedRendererUrl('file:///C:/app/dist/other.html', trusted)).toBe(false);
    expect(isTrustedRendererUrl('file:///C:/app/dist/other/#/login', trusted)).toBe(false);
    expect(isTrustedRendererUrl('file:///C:/app/dist/index.html?x=1', trusted)).toBe(false);
    expect(isTrustedRendererUrl('https://example.com/index.html', trusted)).toBe(false);
  });
});
