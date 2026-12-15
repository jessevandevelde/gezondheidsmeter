import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { switchMap, tap } from 'rxjs';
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
  protected readonly fieldError = signal('');
  protected readonly today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
  protected readonly registered = signal(false);
  private readonly passwordLimit = 72;
  private readonly conflict = 409;
  private readonly auth = inject(LoginPageService);
  private readonly router = inject(Router);

  protected register(event: SubmitEvent, form: HTMLFormElement): void {
    event.preventDefault();

    if (!this.validInvitation || this.busy() || this.registered()) {
      return;
    }

    const data = new FormData(form);

    const field = (name: string): string => {
      const value = data.get(name);

      return typeof value === 'string' ? value : '';
    };

    const registration: Registration = {
      firstName: field('firstName').trim(),
      lastName: field('lastName').trim(),
      email: field('email').trim().toLowerCase(),
      birthDate: field('birthDate'),
      password: field('password'),
      invitationToken: this.token,
      privacyAccepted: data.get('privacy') === 'on',
      privacyVersion: '1.0',
    };

    this.fieldError.set('');

    if (registration.password !== field('repeatPassword')) {
      this.fieldError.set('De wachtwoorden zijn niet hetzelfde.');

      return;
    }

    if (new TextEncoder().encode(registration.password).length > this.passwordLimit) {
      this.fieldError.set('Je wachtwoord is te lang.');

      return;
    }

    if (!registration.firstName || !registration.lastName || registration.birthDate > this.today || !registration.privacyAccepted) {
      this.error.set('Controleer je naam, geboortedatum en toestemming.');

      return;
    }

    this.busy.set(true);
    this.error.set('');

    this.auth.register(registration).pipe(
      tap(() => {
        this.registered.set(true);
      }),
      switchMap(() => this.auth.login({ email: registration.email, password: registration.password })),
    ).subscribe({
      next: (response) => {
        this.busy.set(false);
        void this.router.navigateByUrl(response.mustChangePassword ? '/wachtwoord' : '/vandaag');
      },
      error: (error: unknown) => {
        this.busy.set(false);

        if (this.registered()) {
          this.error.set('Je account is gemaakt. Log nu in met je e-mailadres en wachtwoord.');

          return;
        }

        this.error.set(error instanceof HttpErrorResponse && error.status === this.conflict
          ? 'Deze link werkt niet meer of het account bestaat al. Vraag je teambeheerder om hulp.'
          : 'Registreren is niet gelukt. Controleer je gegevens en probeer opnieuw.');
      },
    });
  }
}
