import { AdminBridgeError } from './admin-bridge';
import type { UiError } from './models';

export function toUiError(error: unknown): UiError {
  if (error instanceof AdminBridgeError) {
    return {
      code: error.code,
      message: withRetryAfter(error.message, error.retryAfterSeconds),
      ...(error.retryAfterSeconds === undefined
        ? {}
        : { retryAfterSeconds: error.retryAfterSeconds }),
    };
  }

  return {
    code: 'unexpected',
    message: 'Ocurrió un error inesperado. Inténtalo de nuevo.',
  };
}

export function withRetryAfter(message: string, retryAfterSeconds?: number): string {
  if (retryAfterSeconds === undefined) {
    return message;
  }

  return `${message} Espera ${retryAfterSeconds} segundos.`;
}
