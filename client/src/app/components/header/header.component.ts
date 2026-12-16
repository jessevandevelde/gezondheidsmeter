import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LoginPageService } from '../../login-page/login-page.service';

@Component({
  selector: 'gm-header',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeaderComponent {
  protected readonly session = inject(LoginPageService);
  protected readonly teamAdmin = signal(false);

  public constructor() {
    // Only decides whether the link is shown. The server checks the role on every request.
    effect((onCleanup) => {
      this.teamAdmin.set(false);

      if (!this.session.signedIn()) {
        return;
      }

      const request = this.session.profile().subscribe({
        next: (profile) => {
          this.teamAdmin.set(profile.role === 'team_admin');
        },
        error: () => {
          this.teamAdmin.set(false);
        },
      });

      onCleanup(() => {
        request.unsubscribe();
      });
    });
  }
}
