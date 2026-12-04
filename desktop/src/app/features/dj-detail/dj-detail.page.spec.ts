import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_BRIDGE, type AdminBridge } from '../../core/admin-bridge';
import type { DjDetailDto, IpcResult } from '../../core/models';
import { DjDetailPage } from './dj-detail.page';

const DJ_ID = '33333333-3333-4333-8333-333333333333';
const INSTAGRAM_URL = 'https://instagram.com/djluna';

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let index = 0; index < 5; index += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
}

const DETAIL: DjDetailDto = {
  id: DJ_ID,
  email: 'luna@example.com',
  artistName: 'DJ Luna',
  estado: 'suspendido',
  createdAt: '2026-01-10T12:00:00Z',
  description: 'Sesiones de house y disco.',
  startYear: 2019,
  photoUrl: null,
  socialLinks: {
    instagram: INSTAGRAM_URL,
    facebook: null,
    tiktok: null,
    youtube: null,
    soundcloud: null,
  },
};

describe('DjDetailPage', () => {
  let getDj: (id: string) => Promise<IpcResult<DjDetailDto>>;
  let openExternal: (url: string) => Promise<IpcResult<null>>;

  beforeEach(() => {
    getDj = vi.fn(async (): Promise<IpcResult<DjDetailDto>> => ({ ok: true, value: DETAIL }));
    openExternal = vi.fn(async (): Promise<IpcResult<null>> => ({ ok: true, value: null }));

    const bridge: AdminBridge = {
      getSession: async () => ({ ok: true, value: { authenticated: false } }),
      login: async () => ({
        ok: false,
        error: { code: 'unexpected', message: 'No usado.' },
      }),
      logout: async () => ({ ok: true, value: null }),
      listDjs: async () => ({
        ok: true,
        value: { items: [], page: 1, pageSize: 20, totalCount: 0, hasMore: false },
      }),
      getDj,
      openExternal,
      onSessionExpired: () => () => undefined,
    };

    TestBed.configureTestingModule({
      imports: [DjDetailPage],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ADMIN_BRIDGE, useValue: bridge },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: DJ_ID }) },
          },
        },
      ],
    });
  });

  it('carga el detalle y usa la inicial cuando no hay foto', async () => {
    const fixture = TestBed.createComponent(DjDetailPage);
    fixture.detectChanges();
    await flush(fixture);

    expect(getDj).toHaveBeenCalledWith(DJ_ID);
    expect(fixture.nativeElement.textContent).toContain('DJ Luna');
    expect(fixture.nativeElement.textContent).toContain('Sesiones de house y disco.');
    expect(fixture.nativeElement.textContent).toContain('Suspendido');
    expect(fixture.nativeElement.textContent).toContain('2019');
    expect(fixture.nativeElement.querySelector('.profile-photo').textContent.trim()).toBe('D');
    expect(fixture.nativeElement.querySelector('.profile-photo img')).toBeNull();
  });

  it('abre las redes sociales mediante el puente', async () => {
    const fixture = TestBed.createComponent(DjDetailPage);
    fixture.detectChanges();
    await flush(fixture);

    const social = fixture.nativeElement.querySelector('.social-list button') as HTMLButtonElement;
    social.click();
    await flush(fixture);

    expect(openExternal).toHaveBeenCalledWith(INSTAGRAM_URL);
  });
});
