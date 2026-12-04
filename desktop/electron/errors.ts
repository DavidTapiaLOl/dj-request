import type { AdminErrorCode, AdminErrorDto } from './types';

export class AdminApiError extends Error {
  constructor(
    readonly code: AdminErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
    readonly fieldErrors?: Record<string, string[]>,
    readonly diagnostic?: string,
  ) {
    super(message);
    this.name = 'AdminApiError';
  }
}

export function toAdminErrorDto(error: unknown): AdminErrorDto {
  if (error instanceof AdminApiError) {
    return {
      code: error.code,
      message: error.message,
      ...(error.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: error.retryAfterSeconds }),
      ...(error.fieldErrors === undefined ? {} : { fieldErrors: error.fieldErrors }),
    };
  }

  return {
    code: 'unexpected',
    message: 'Ocurrió un error inesperado. Inténtalo de nuevo.',
  };
}

export const sessionExpiredMessage =
  'Tu sesión administrativa ya no es válida. Inicia sesión de nuevo.';
