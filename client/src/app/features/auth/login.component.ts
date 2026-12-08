import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'gm-login',
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected login(event: SubmitEvent, email: string, password: string): void {
    event.preventDefault();

    this.busy.set(true);
    this.error.set('');

    this.auth.login(email, password).subscribe({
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
