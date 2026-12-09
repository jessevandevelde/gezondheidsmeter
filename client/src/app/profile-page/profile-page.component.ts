import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { UserProfile } from '../login-page/login-page.interfaces';
import { LoginPageService } from '../login-page/login-page.service';

@Component({
  selector: 'gm-profile-page',
  templateUrl: './profile-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  protected readonly profile = signal<UserProfile | null>(null);
  protected readonly error = signal('');
  protected readonly session = inject(LoginPageService);
  private readonly router = inject(Router);

  public constructor() {
    this.session.profile().subscribe({
      next: (profile) => {
        this.profile.set(profile);
      },
      error: () => {
        this.error.set('Je profiel ophalen is niet gelukt.');
      },
    });
  }

  protected logout(): void {
    this.session.logout().subscribe({
      next: () => {
        void this.router.navigateByUrl('/inloggen');
      },
      error: () => {
        this.error.set('Uitloggen is niet gelukt. Probeer opnieuw.');
      },
    });
  }
}
