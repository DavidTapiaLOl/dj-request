import { Injectable, computed, inject, signal } from '@angular/core';
import { AdminBridgeError } from './admin-bridge';
import { DesktopBridgeService } from './desktop-bridge.service';
import { DjsListStore } from './djs-list.store';
import type { AdminDto, LoginInput } from './models';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly bridge = inject(DesktopBridgeService);
  private readonly djsStore = inject(DjsListStore);

  readonly admin = signal<AdminDto | null>(null);
  readonly notice = signal<string | null>(null);
  readonly authenticated = computed(() => this.admin() !== null);

  private loadPromise: Promise<void> | null = null;

  async ensureLoaded(): Promise<void> {
    if (this.loadPromise === null) {
      this.loadPromise = this.load();
    }

    return this.loadPromise;
  }

  async login(input: LoginInput): Promise<AdminDto> {
    const admin = await this.bridge.login(input);
    this.djsStore.reset();
    this.notice.set(null);
    this.admin.set(admin);
    return admin;
  }

  async logout(): Promise<void> {
    try {
      await this.bridge.logout();
    } catch (error) {
      if (!(error instanceof AdminBridgeError)) {
        throw error;
      }
    } finally {
      this.clear();
    }
  }

  clear(): void {
    this.admin.set(null);
    this.djsStore.reset();
  }

  expire(message: string): void {
    this.clear();
    this.notice.set(message);
  }

  dismissNotice(): void {
    this.notice.set(null);
  }

  private async load(): Promise<void> {
    try {
      const session = await this.bridge.getSession();
      this.admin.set(session.authenticated ? (session.admin ?? null) : null);
    } catch {
      this.admin.set(null);
    }
  }
}
