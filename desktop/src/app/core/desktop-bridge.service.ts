import { Injectable, inject } from '@angular/core';
import { ADMIN_BRIDGE, unwrap } from './admin-bridge';
import type {
  AdminDto,
  DjDetailDto,
  DjPageDto,
  ListDjsQuery,
  LoginInput,
  SessionDto,
  SessionExpiredEvent,
} from './models';

@Injectable({ providedIn: 'root' })
export class DesktopBridgeService {
  private readonly bridge = inject(ADMIN_BRIDGE);

  async getSession(): Promise<SessionDto> {
    return unwrap(await this.bridge.getSession());
  }

  async login(input: LoginInput): Promise<AdminDto> {
    return unwrap(await this.bridge.login(input));
  }

  async logout(): Promise<void> {
    unwrap(await this.bridge.logout());
  }

  async listDjs(query: ListDjsQuery): Promise<DjPageDto> {
    return unwrap(await this.bridge.listDjs(query));
  }

  async getDj(id: string): Promise<DjDetailDto> {
    return unwrap(await this.bridge.getDj(id));
  }

  async openExternal(url: string): Promise<void> {
    unwrap(await this.bridge.openExternal(url));
  }

  onSessionExpired(callback: (event: SessionExpiredEvent) => void): () => void {
    return this.bridge.onSessionExpired(callback);
  }
}
