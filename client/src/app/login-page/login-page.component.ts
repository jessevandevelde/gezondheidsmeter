import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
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
  private readonly loginPageService = inject(LoginPageService);
  private readonly router = inject(Router);

  protected get demoAvailable(): boolean {
    return this.loginPageService.demoAvailable;
  }

  protected demo(): void {
    this.login({ email: 'demo@example.com', password: 'DemoTest2026!' });
  }

  protected login(credentials: LoginCredentials): void {
    this.busy.set(true);
    this.error.set('');

    this.loginPageService.login(credentials).subscribe({
      next: (response) => {
        this.busy.set(false);

        if (response.mustChangePassword) {
          this.error.set('Je moet eerst je wachtwoord wijzigen.');
        }
        else {
          void this.router.navigateByUrl('/vandaag');
        }
      },
      error: () => {
        this.busy.set(false);
        this.error.set('Inloggen is niet gelukt. Controleer je gegevens.');
      },
    });
  }
}
