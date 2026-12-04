import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_BRIDGE, type AdminBridge } from '../../core/admin-bridge';
import type { DjPageDto, ListDjsQuery } from '../../core/models';
import { DjsListPage } from './djs-list.page';

const DJ_ID = '22222222-2222-4222-8222-222222222222';

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let index = 0; index < 5; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
}

describe('DjsListPage', () => {
  let listDjs: (query: ListDjsQuery) => Promise<{ ok: true; value: DjPageDto }>;

  beforeEach(() => {
    listDjs = vi.fn(async (): Promise<{ ok: true; value: DjPageDto }> => ({
      ok: true,
      value: {
        items: [
          {
            id: DJ_ID,
            email: 'luna@example.com',
            artistName: 'DJ Luna',
            estado: 'activo',
            createdAt: '2026-01-10T12:00:00Z',
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        hasMore: false,
      },
    }));

    const bridge: AdminBridge = {
      getSession: async () => ({
        ok: true,
        value: {
          authenticated: true,
          admin: {
            id: '11111111-1111-4111-8111-111111111111',
            name: 'Administradora',
            email: 'admin@example.com',
          },
        },
      }),
      login: async () => ({
        ok: false,
        error: { code: 'unexpected', message: 'No usado.' },
      }),
      logout: async () => ({ ok: true, value: null }),
      listDjs,
      getDj: async () => ({ ok: false, error: { code: 'notFound', message: 'No encontrado.' } }),
      openExternal: async () => ({ ok: true, value: null }),
      onSessionExpired: () => () => undefined,
    };

    TestBed.configureTestingModule({
      imports: [DjsListPage],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ADMIN_BRIDGE, useValue: bridge },
      ],
    });
  });

  it('carga y muestra la primera página', async () => {
    const fixture = TestBed.createComponent(DjsListPage);
    fixture.detectChanges();
    await flush(fixture);

    expect(listDjs).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
    expect(fixture.nativeElement.textContent).toContain('DJ Luna');
    expect(fixture.nativeElement.textContent).toContain('Activo');
    expect(fixture.nativeElement.textContent).toContain('1–1 de 1');
  });

  it('vuelve a la primera página y aplica el filtro de estado', async () => {
    const fixture = TestBed.createComponent(DjsListPage);
    fixture.detectChanges();
    await flush(fixture);

    fixture.componentInstance.onEstado('activo');
    await flush(fixture);

    expect(listDjs).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, estado: 'activo' });
  });
});
