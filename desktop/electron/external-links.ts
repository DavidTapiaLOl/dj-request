import { isIP } from 'node:net';
import { AdminApiError } from './errors';

const allowedDomains = [
  'instagram.com',
  'facebook.com',
  'tiktok.com',
  'youtube.com',
  'soundcloud.com',
  'youtu.be',
];

export function parseAllowedExternalUrl(value: unknown): string {
  if (typeof value !== 'string') {
    throw new AdminApiError('validation', 'El enlace no es válido.');
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 2048) {
    throw new AdminApiError('validation', 'El enlace no es válido.');
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new AdminApiError('validation', 'El enlace no es válido.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AdminApiError('validation', 'Solo se permiten enlaces HTTP o HTTPS.');
  }

  if (url.username.length > 0 || url.password.length > 0) {
    throw new AdminApiError('validation', 'El enlace no puede incluir credenciales.');
  }

  if (url.hostname.length === 0) {
    throw new AdminApiError('validation', 'El enlace no tiene un dominio válido.');
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (isIP(hostname) !== 0) {
    throw new AdminApiError('validation', 'El enlace no tiene un dominio permitido.');
  }

  const allowed = allowedDomains.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );

  if (!allowed) {
    throw new AdminApiError('validation', 'El enlace no pertenece a una red social permitida.');
  }

  if (url.port.length > 0) {
    throw new AdminApiError('validation', 'El enlace no puede usar un puerto personalizado.');
  }

  return url.href;
}
