import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_BRIDGE, type AdminBridge } from '../../core/admin-bridge';
import type { AdminDto, IpcResult } from '../../core/models';
import { LoginPage } from './login.page';

const ADMIN: AdminDto = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Administradora',
  email: 'admin@example.com',
};

describe('LoginPage', () => {
  let login: (input: { email: string; password: string }) => Promise<IpcResult<AdminDto>>;

  beforeEach(() => {
    login = vi.fn(async (): Promise<IpcResult<AdminDto>> => ({ ok: true, value: ADMIN }));

    const bridge: AdminBridge = {
      getSession: async () => ({ ok: true, value: { authenticated: false } }),
      login,
      logout: async () => ({ ok: true, value: null }),
      listDjs: async () => ({
        ok: true,
        value: { items: [], page: 1, pageSize: 20, totalCount: 0, hasMore: false },
      }),
      getDj: async () => ({ ok: false, error: { code: 'notFound', message: 'No encontrado.' } }),
      openExternal: async () => ({ ok: true, value: null }),
      onSessionExpired: () => () => undefined,
    };

    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ADMIN_BRIDGE, useValue: bridge },
      ],
    });
  });

  it('valida el correo y la contraseña antes de llamar al puente', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();

    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(login).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('El correo es obligatorio.');
    expect(fixture.nativeElement.textContent).toContain('La contraseña es obligatoria.');
  });

  it('alterna la visibilidad de la contraseña', () => {
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();

    const password = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    const toggle = fixture.nativeElement.querySelector('.field__action') as HTMLButtonElement;

    expect(password.type).toBe('password');
    toggle.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');
  });

  it('inicia sesión y navega al listado', async () => {
    const fixture = TestBed.createComponent(LoginPage);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();

    fixture.componentInstance.setEmail('admin@example.com');
    fixture.componentInstance.setPassword('secreto');

    await fixture.componentInstance.submit();

    expect(login).toHaveBeenCalledWith({ email: 'admin@example.com', password: 'secreto' });
    expect(navigate).toHaveBeenCalledWith('/djs');
  });
});
