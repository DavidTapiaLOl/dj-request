import { Injectable, signal } from '@angular/core';
import type { DjEstado, DjListItemDto, UiError } from './models';

@Injectable({ providedIn: 'root' })
export class DjsListStore {
  readonly search = signal('');
  readonly estado = signal<DjEstado | ''>('');
  readonly page = signal(1);
  readonly pageSize = 20;
  readonly items = signal<DjListItemDto[]>([]);
  readonly totalCount = signal(0);
  readonly hasMore = signal(false);
  readonly loading = signal(false);
  readonly loadedOnce = signal(false);
  readonly error = signal<UiError | null>(null);

  reset(): void {
    this.search.set('');
    this.estado.set('');
    this.page.set(1);
    this.items.set([]);
    this.totalCount.set(0);
    this.hasMore.set(false);
    this.loading.set(false);
    this.loadedOnce.set(false);
    this.error.set(null);
  }
}
