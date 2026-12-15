import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { UserProfile } from '../login-page/login-page.interfaces';
import { LoginPageService } from '../login-page/login-page.service';

@Component({
  selector: 'gm-profile-page',
  imports: [RouterLink],
  templateUrl: './profile-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  protected readonly profile = signal<UserProfile | null>(null);
  protected readonly error = signal('');
  protected readonly loading = signal(true);
  protected readonly signingOut = signal(false);
  protected readonly session = inject(LoginPageService);
  private readonly router = inject(Router);

  public constructor() {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    this.session.profile().subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Je profiel ophalen is niet gelukt.');
      },
    });
  }

  protected logout(): void {
    if (this.signingOut()) {
      return;
    }

    this.signingOut.set(true);
    this.error.set('');
    this.session.logout().subscribe({
      next: () => {
        void this.router.navigateByUrl('/inloggen');
      },
      error: () => {
        this.signingOut.set(false);
        this.error.set('Uitloggen is niet gelukt. Probeer opnieuw.');
      },
    });
  }
}
