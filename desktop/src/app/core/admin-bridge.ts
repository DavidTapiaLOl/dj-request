import { InjectionToken, type Provider } from '@angular/core';
import type {
  AdminDto,
  AdminErrorCode,
  DjDetailDto,
  DjPageDto,
  IpcResult,
  ListDjsQuery,
  LoginInput,
  SessionDto,
  SessionExpiredEvent,
} from './models';

export interface AdminBridge {
  getSession(): Promise<IpcResult<SessionDto>>;
  login(input: LoginInput): Promise<IpcResult<AdminDto>>;
  logout(): Promise<IpcResult<null>>;
  listDjs(query: ListDjsQuery): Promise<IpcResult<DjPageDto>>;
  getDj(id: string): Promise<IpcResult<DjDetailDto>>;
  openExternal(url: string): Promise<IpcResult<null>>;
  onSessionExpired(callback: (event: SessionExpiredEvent) => void): () => void;
}

export const ADMIN_BRIDGE = new InjectionToken<AdminBridge>('ADMIN_BRIDGE');

export class AdminBridgeError extends Error {
  constructor(
    readonly code: AdminErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AdminBridgeError';
  }
}

export function unwrap<T>(result: IpcResult<T>): T {
  if (result.ok) {
    return result.value;
  }

  throw new AdminBridgeError(
    result.error.code,
    result.error.message,
    result.error.retryAfterSeconds,
    result.error.fieldErrors,
  );
}

export function provideAdminBridge(): Provider {
  return {
    provide: ADMIN_BRIDGE,
    useFactory: (): AdminBridge => {
      const bridge = (globalThis as { djAdmin?: AdminBridge }).djAdmin;
      if (!bridge) {
        throw new Error('El puente de escritorio no está disponible.');
      }

      return bridge;
    },
  };
}
