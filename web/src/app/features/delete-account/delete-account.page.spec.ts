import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccountDeletionService } from '../../core/account-deletion.service';
import { DeleteAccountPage } from './delete-account.page';

type MockFn = ReturnType<typeof vi.fn>;

describe('DeleteAccountPage', () => {
  let service: { authenticate: MockFn; deleteAccount: MockFn };

  function createPage(): DeleteAccountPage {
    const fixture = TestBed.createComponent(DeleteAccountPage);
    return fixture.componentInstance;
  }

  function fillValidForm(page: DeleteAccountPage, password = 'validpassphrase123'): void {
    page.form.setValue({
      email: 'dj@test.com',
      password,
      confirmed: true,
    });
  }

  beforeEach(async () => {
    service = {
      authenticate: vi.fn().mockReturnValue(of('access-token')),
      deleteAccount: vi.fn().mockReturnValue(of(void 0)),
    };

    await TestBed.configureTestingModule({
      imports: [DeleteAccountPage],
      providers: [
        provideRouter([]),
        { provide: AccountDeletionService, useValue: service },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('blocks submission until the form is valid and confirmed', async () => {
    const page = createPage();
    page.form.setValue({ email: 'no-es-correo', password: '', confirmed: false });

    await page.onSubmit();

    expect(page.showEmailError()).toBe(true);
    expect(page.showPasswordError()).toBe(true);
    expect(page.showConfirmationError()).toBe(true);
    expect(service.authenticate).not.toHaveBeenCalled();
    expect(service.deleteAccount).not.toHaveBeenCalled();
  });

  it('authenticates, deletes the account and clears the password on success', async () => {
    const page = createPage();
    fillValidForm(page);

    await page.onSubmit();

    expect(service.authenticate).toHaveBeenCalledWith('dj@test.com', 'validpassphrase123');
    expect(service.deleteAccount).toHaveBeenCalledWith('access-token', 'validpassphrase123');
    expect(page.deleted()).toBe(true);
    expect(page.submitting()).toBe(false);
    expect(page.form.controls.password.value).toBe('');
  });

  it('shows a clear message for incorrect credentials', async () => {
    service.authenticate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 401 })),
    );
    const page = createPage();
    fillValidForm(page);

    await page.onSubmit();

    expect(page.deleted()).toBe(false);
    expect(page.errorMessage()).toContain('correo o la contraseña');
    expect(service.deleteAccount).not.toHaveBeenCalled();
  });

  it('shows a network message when the server is unreachable', async () => {
    service.authenticate.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 0 })),
    );
    const page = createPage();
    fillValidForm(page);

    await page.onSubmit();

    expect(page.errorMessage()).toContain('No pudimos conectar con el servidor');
  });

  it('shows the password validation message returned by the API', async () => {
    service.deleteAccount.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { errors: { Password: ['La contrasena no es correcta.'] } },
          }),
      ),
    );
    const page = createPage();
    fillValidForm(page);

    await page.onSubmit();

    expect(page.errorMessage()).toBe('La contrasena no es correcta.');
  });

  it('does not submit twice while a deletion is in progress', async () => {
    let resolveDelete: (() => void) | undefined;
    service.deleteAccount.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveDelete = resolve;
      }),
    );
    const page = createPage();
    fillValidForm(page);

    const first = page.onSubmit();
    await page.onSubmit();

    expect(service.authenticate).toHaveBeenCalledTimes(1);
    expect(service.deleteAccount).toHaveBeenCalledTimes(1);

    resolveDelete?.();
    await first;
  });
});
