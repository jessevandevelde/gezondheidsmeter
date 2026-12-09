import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, isDevMode, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { catchError, map, of, tap } from 'rxjs';
import type { LoginCredentials, LoginResponse, Registration, UserProfile } from './login-page.interfaces';

@Injectable({ providedIn: 'root' })
export class LoginPageService {
  public readonly demoAvailable = isDevMode() && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  private readonly http = inject(HttpClient);
  private readonly token = signal<string | null>(null);
  private readonly demoSession = signal(false);
  private readonly passwordRequired = signal(false);

  public isDemo(): boolean {
    return this.demoSession();
  }

  public signedIn(): boolean {
    return this.demoSession() || (this.token() !== null && !this.passwordRequired());
  }

  public login(credentials: LoginCredentials): Observable<LoginResponse> {
    if (this.demoAvailable && credentials.email.trim().toLowerCase() === 'demo@example.com' && credentials.password === 'DemoTest2026!') {
      this.token.set(null);
      this.passwordRequired.set(false);
      this.demoSession.set(true);

      return of({ accessToken: null, mustChangePassword: false });
    }

    return this.http.post<LoginResponse>('/api/auth/login', credentials).pipe(
      tap((response) => {
        this.demoSession.set(false);
        this.token.set(response.accessToken);
        this.passwordRequired.set(response.mustChangePassword);
      }),
    );
  }

  public restore(): Observable<boolean> {
    if (this.signedIn()) {
      return of(true);
    }

    return this.http.post<LoginResponse>('/api/auth/refresh', {}).pipe(
      tap((response) => {
        this.token.set(response.accessToken);
        this.passwordRequired.set(response.mustChangePassword);
      }),
      map(() => this.signedIn()),
      catchError(() => of(false)),
    );
  }

  public register(registration: Registration): Observable<{ registered: boolean }> {
    return this.http.post<{ registered: boolean }>('/api/auth/register', registration);
  }

  public profile(): Observable<UserProfile> {
    if (this.isDemo()) {
      return of({ firstName: 'Demo', lastName: 'Gebruiker', email: 'demo@example.com', role: 'gebruiker' });
    }

    return this.http.get<UserProfile>('/api/auth/me', {
      headers: new HttpHeaders().set('Authorization', `Bearer ${this.token() ?? ''}`),
    });
  }

  public logout(): Observable<void> {
    const request: Observable<unknown> = this.isDemo() ? of(undefined) : this.http.post<unknown>('/api/auth/logout', {});

    return request.pipe(
      tap(() => {
        this.token.set(null);
        this.demoSession.set(false);
        this.passwordRequired.set(false);
      }),
      map(() => undefined),
    );
  }
}
