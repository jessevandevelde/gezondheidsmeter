import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { tap } from 'rxjs';
import type { LoginCredentials, LoginResponse } from './login-page.interfaces';

@Injectable({ providedIn: 'root' })
export class LoginPageService {
  private readonly http = inject(HttpClient);
  private readonly token = signal<string | null>(null);

  public login(credentials: LoginCredentials): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/auth/login', credentials).pipe(
      tap((response) => {
        this.token.set(response.accessToken);
      }),
    );
  }
}
