import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { buildApiUrl } from './api-config';

interface LoginResponse {
  accessToken: string;
}

@Injectable({ providedIn: 'root' })
export class AccountDeletionService {
  private readonly http = inject(HttpClient);

  authenticate(email: string, password: string): Observable<string> {
    return this.http
      .post<LoginResponse>(buildApiUrl('/auth/login'), { email, password })
      .pipe(map((response) => response.accessToken));
  }

  deleteAccount(accessToken: string, password: string): Observable<void> {
    return this.http.delete<void>(buildApiUrl('/auth/account'), {
      headers: new HttpHeaders({ Authorization: `Bearer ${accessToken}` }),
      body: { password },
    });
  }
}
