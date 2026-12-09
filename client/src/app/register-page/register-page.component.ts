import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import type { Registration } from '../login-page/login-page.interfaces';
import { LoginPageService } from '../login-page/login-page.service';

@Component({
  selector: 'gm-register-page',
  imports: [RouterLink],
  templateUrl: './register-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterPageComponent {
  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';
  protected readonly validInvitation = /^[\w-]{64}$/u.test(this.token);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private readonly auth = inject(LoginPageService);
  private readonly router = inject(Router);

  protected register(event: SubmitEvent, form: HTMLFormElement): void {
    event.preventDefault();

    if (!this.validInvitation || this.busy()) {
      return;
    }

    const data = new FormData(form);

    const field = (name: string): string => {
      const value = data.get(name);

      return typeof value === 'string' ? value : '';
    };

    const registration: Registration = {
      firstName: field('firstName'),
      lastName: field('lastName'),
      email: field('email'),
      birthDate: field('birthDate'),
      password: field('password'),
      invitationToken: this.token,
      privacyAccepted: data.get('privacy') === 'on',
      privacyVersion: '1.0',
    };

    this.busy.set(true);
    this.error.set('');

    this.auth.register(registration).pipe(
      switchMap(() => this.auth.login({ email: registration.email, password: registration.password })),
    ).subscribe({
      next: () => {
        this.busy.set(false);
        void this.router.navigateByUrl('/vandaag');
      },
      error: () => {
        this.busy.set(false);
        this.error.set('Registratie of inloggen is niet gelukt. Controleer je uitnodiging of probeer in te loggen.');
      },
    });
  }
}
