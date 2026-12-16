import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, isDevMode, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { catchError, finalize, map, of, shareReplay, switchMap, tap, throwError } from 'rxjs';
import type { LoginCredentials, LoginResponse, Registration, UserProfile } from './login-page.interfaces';

@Injectable({ providedIn: 'root' })
export class LoginPageService {
  public readonly demoAvailable = isDevMode() && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  private readonly http = inject(HttpClient);
  private readonly token = signal<string | null>(null);
  private readonly demoSession = signal(false);
  private readonly passwordRequired = signal(false);
  private readonly expiresAt = signal(0);
  private readonly milliseconds = 1000;
  private readonly unauthorized = 401;
  private refreshRequest: Observable<boolean> | null = null;

  public isDemo(): boolean {
    return this.demoSession();
  }

  public signedIn(): boolean {
    return this.demoSession() || (this.token() !== null && !this.passwordRequired());
  }

  public mustChangePassword(): boolean {
    return this.passwordRequired();
  }

  public login(credentials: LoginCredentials): Observable<LoginResponse> {
    if (this.demoAvailable && credentials.email.trim().toLowerCase() === 'demo@example.com' && credentials.password === 'DemoTest2026!') {
      this.clear();
      this.demoSession.set(true);

      return of({ accessToken: null, mustChangePassword: false });
    }

    return this.http.post<LoginResponse>('/api/auth/login', credentials).pipe(
      tap((response) => { this.setSession(response); }),
    );
  }

  public restore(): Observable<boolean> {
    if (this.isDemo() || (this.token() !== null && Date.now() < this.expiresAt())) {
      return of(this.signedIn());
    }

    return this.refresh();
  }

  public register(registration: Registration): Observable<{ registered: boolean }> {
    return this.http.post<{ registered: boolean }>('/api/auth/register', registration);
  }

  public profile(): Observable<UserProfile> {
    if (this.isDemo()) {
      return of({ firstName: 'Demo', lastName: 'Gebruiker', email: 'demo@example.com', role: 'gebruiker' });
    }

    return this.get<UserProfile>('/api/auth/me');
  }

  // Read requests may be repeated once after a successful refresh.
  public get<T>(url: string): Observable<T> {
    return this.http.get<T>(url, { headers: this.headers() }).pipe(
      catchError((error: unknown) => {
        if (!(error instanceof HttpErrorResponse) || error.status !== this.unauthorized) {
          return throwError(() => error);
        }

        return this.refresh().pipe(
          switchMap(signedIn => signedIn
            ? this.http.get<T>(url, { headers: this.headers() })
            : throwError(() => error)),
        );
      }),
    );
  }

  // Changes are sent once. An expired token is refreshed first, so a change is never repeated.
  public post<T>(url: string, body: object): Observable<T> {
    return this.restore().pipe(
      switchMap(() => this.http.post<T>(url, body, { headers: this.headers() })),
    );
  }

  public delete(url: string): Observable<void> {
    return this.restore().pipe(
      switchMap(() => this.http.delete<unknown>(url, { headers: this.headers() })),
      map(() => undefined),
    );
  }

  public changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<unknown>('/api/auth/password', { currentPassword, newPassword }, { headers: this.headers() }).pipe(
      tap(() => { this.clear(); }),
      map(() => undefined),
    );
  }

  public logout(): Observable<void> {
    const request: Observable<unknown> = this.isDemo() ? of(undefined) : this.http.post<unknown>('/api/auth/logout', {});

    return request.pipe(
      tap(() => { this.clear(); }),
      map(() => undefined),
    );
  }

  private headers(): HttpHeaders {
    return new HttpHeaders().set('Authorization', `Bearer ${this.token() ?? ''}`);
  }

  private setSession(response: LoginResponse): void {
    this.demoSession.set(false);
    this.token.set(response.accessToken);
    this.passwordRequired.set(response.mustChangePassword);
    this.expiresAt.set(Date.now() + (response.expiresIn ?? 0) * this.milliseconds);
  }

  private clear(): void {
    this.token.set(null);
    this.demoSession.set(false);
    this.passwordRequired.set(false);
    this.expiresAt.set(0);
  }

  private refresh(): Observable<boolean> {
    this.refreshRequest ??= this.http.post<LoginResponse>('/api/auth/refresh', {}).pipe(
      tap((response) => { this.setSession(response); }),
      map(() => this.signedIn()),
      catchError(() => {
        this.clear();

        return of(false);
      }),
      finalize(() => {
        this.refreshRequest = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.refreshRequest;
  }
}
