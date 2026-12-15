import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LoginFormComponent } from './components/login-form/login-form.component';
import type { LoginCredentials } from './login-page.interfaces';
import { LoginPageService } from './login-page.service';

@Component({
  selector: 'gm-login-page',
  imports: [LoginFormComponent, RouterLink],
  templateUrl: './login-page.component.html',
  styleUrl: './login-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPageComponent {
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly ready = signal(false);
  protected readonly auth = inject(LoginPageService);
  protected readonly changingPassword = inject(ActivatedRoute).snapshot.routeConfig?.path === 'wachtwoord';
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly passwordMinimum = 12;
  private readonly passwordLimit = 72;
  private readonly rateLimited = 429;

  public constructor() {
    this.auth.restore().subscribe((signedIn) => {
      if (this.changingPassword) {
        if ((!signedIn && !this.auth.mustChangePassword()) || this.auth.isDemo()) {
          void this.router.navigateByUrl('/inloggen');

          return;
        }
      }
      else if (this.auth.mustChangePassword()) {
        void this.router.navigate(['/wachtwoord'], { queryParamsHandling: 'preserve' });

        return;
      }
      else if (signedIn) {
        void this.router.navigateByUrl(this.destination());

        return;
      }

      if (this.route.snapshot.queryParamMap.get('gewijzigd') === '1') {
        this.notice.set('Je wachtwoord is gewijzigd. Log opnieuw in.');
      }

      this.ready.set(true);
    });
  }

  protected get demoAvailable(): boolean {
    return this.auth.demoAvailable;
  }

  protected demo(): void {
    this.login({ email: 'demo@example.com', password: 'DemoTest2026!' });
  }

  protected login(credentials: LoginCredentials): void {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set('');

    this.auth.login(credentials).subscribe({
      next: (response) => {
        this.busy.set(false);

        if (response.mustChangePassword) {
          void this.router.navigate(['/wachtwoord'], { queryParamsHandling: 'preserve' });
        }
        else {
          void this.router.navigateByUrl(this.destination());
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(error instanceof HttpErrorResponse && error.status === this.rateLimited
          ? 'Te veel pogingen. Probeer het over 15 minuten opnieuw.'
          : 'Inloggen is niet gelukt. Controleer je gegevens of probeer het later opnieuw.');
      },
    });
  }

  protected changePassword(event: SubmitEvent, current: string, next: string, repeat: string): void {
    event.preventDefault();

    if (this.busy()) {
      return;
    }

    if (next.length < this.passwordMinimum || new TextEncoder().encode(next).length > this.passwordLimit || next === current) {
      this.error.set('Kies een ander wachtwoord van minimaal 12 tekens en maximaal 72 bytes.');

      return;
    }

    if (next !== repeat) {
      this.error.set('De nieuwe wachtwoorden zijn niet hetzelfde.');

      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.auth.changePassword(current, next).subscribe({
      next: () => {
        this.busy.set(false);
        void this.router.navigate(['/inloggen'], { queryParams: { gewijzigd: '1', terug: this.destination() } });
      },
      error: () => {
        this.busy.set(false);
        this.error.set('Wijzigen is niet gelukt. Controleer je huidige wachtwoord of log opnieuw in.');
      },
    });
  }

  private destination(): string {
    const requested = this.route.snapshot.queryParamMap.get('terug') ?? '';

    return ['/vandaag', '/dagboek', '/profiel', '/check-in', '/artikelen'].includes(requested) ? requested : '/vandaag';
  }
}
