import {
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DesktopBridgeService } from '../../core/desktop-bridge.service';
import { DjsListStore } from '../../core/djs-list.store';
import { formatDate } from '../../core/date-format';
import type { DjEstado, ListDjsQuery } from '../../core/models';
import { toUiError } from '../../core/ui-error';
import { AdminHeader } from '../../shared/admin-header/admin-header';
import { StateBadge } from '../../shared/state-badge/state-badge';

@Component({
  selector: 'app-djs-list-page',
  imports: [FormsModule, RouterLink, AdminHeader, StateBadge],
  templateUrl: './djs-list.page.html',
  styleUrl: './djs-list.page.scss',
})
export class DjsListPage implements OnDestroy {
  private readonly bridge = inject(DesktopBridgeService);
  private readonly searchChanges = new Subject<void>();

  readonly store = inject(DjsListStore);
  readonly retrying = signal(false);

  readonly rangeStart = computed(() => {
    const total = this.store.totalCount();
    return total === 0 ? 0 : (this.store.page() - 1) * this.store.pageSize + 1;
  });

  readonly rangeEnd = computed(() =>
    Math.min(this.store.page() * this.store.pageSize, this.store.totalCount()),
  );

  readonly emptyTitle = computed(() => {
    if (this.store.search().trim().length > 0) {
      return 'Sin coincidencias';
    }

    if (this.store.estado() !== '') {
      return 'No hay DJs con este estado';
    }

    return 'Todavía no hay DJs';
  });

  readonly emptyMessage = computed(() => {
    if (this.store.search().trim().length > 0) {
      return 'Prueba con otro nombre, artista o correo.';
    }

    if (this.store.estado() !== '') {
      return 'Cambia el filtro para ver otros resultados.';
    }

    return 'Los DJs registrados aparecerán aquí.';
  });

  private requestEpoch = 0;

  constructor() {
    this.searchChanges
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe(() => {
        this.store.page.set(1);
        void this.load();
      });

    effect(() => {
      if (!this.store.loadedOnce() && !this.store.loading()) {
        void this.load();
      }
    });
  }

  ngOnDestroy(): void {
    this.requestEpoch += 1;
    this.store.loading.set(false);
  }

  onSearch(value: string): void {
    this.store.search.set(value);
    this.requestEpoch += 1;
    this.store.error.set(null);
    this.store.loading.set(true);
    this.searchChanges.next();
  }

  onEstado(value: string): void {
    const estado: DjEstado | '' =
      value === 'activo' || value === 'suspendido' ? value : '';
    this.store.estado.set(estado);
    this.store.page.set(1);
    void this.load();
  }

  retry(): void {
    this.retrying.set(true);
    void this.load().finally(() => this.retrying.set(false));
  }

  previousPage(): void {
    if (this.store.page() <= 1 || this.store.loading()) {
      return;
    }

    this.store.page.update((page) => page - 1);
    void this.load();
  }

  nextPage(): void {
    if (!this.store.hasMore() || this.store.loading()) {
      return;
    }

    this.store.page.update((page) => page + 1);
    void this.load();
  }

  formatDate(value: string): string {
    return formatDate(value);
  }

  private async load(): Promise<void> {
    const epoch = ++this.requestEpoch;
    this.store.loading.set(true);
    this.store.error.set(null);

    const query: ListDjsQuery = {
      page: this.store.page(),
      pageSize: this.store.pageSize,
    };

    const search = this.store.search().trim();
    if (search.length > 0) {
      query.search = search;
    }

    const estado = this.store.estado();
    if (estado !== '') {
      query.estado = estado;
    }

    try {
      const result = await this.bridge.listDjs(query);
      if (epoch !== this.requestEpoch) {
        return;
      }

      this.store.items.set(result.items);
      this.store.totalCount.set(result.totalCount);
      this.store.hasMore.set(result.hasMore);
    } catch (error) {
      if (epoch !== this.requestEpoch) {
        return;
      }

      this.store.error.set(toUiError(error));
      this.store.items.set([]);
      this.store.totalCount.set(0);
      this.store.hasMore.set(false);
    } finally {
      if (epoch === this.requestEpoch) {
        this.store.loading.set(false);
        this.store.loadedOnce.set(true);
      }
    }
  }
}
