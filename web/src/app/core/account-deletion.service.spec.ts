import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccountDeletionService } from './account-deletion.service';

describe('AccountDeletionService', () => {
  let service: AccountDeletionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(AccountDeletionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('posts credentials and returns the access token', () => {
    let token = '';
    service.authenticate('dj@test.com', 'validpassphrase123').subscribe((value) => {
      token = value;
    });

    const request = http.expectOne('/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: 'dj@test.com',
      password: 'validpassphrase123',
    });
    request.flush({ accessToken: 'access-token' });

    expect(token).toBe('access-token');
  });

  it('deletes the account with the bearer token and current password', () => {
    service.deleteAccount('access-token', 'validpassphrase123').subscribe();

    const request = http.expectOne('/api/auth/account');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(request.request.body).toEqual({ password: 'validpassphrase123' });
    request.flush(null);
  });
});
