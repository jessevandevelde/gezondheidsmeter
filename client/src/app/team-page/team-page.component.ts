import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { Observable } from 'rxjs';
import { TeamInviteComponent } from './components/team-invite/team-invite.component';
import { TeamLicensesComponent } from './components/team-licenses/team-licenses.component';
import { TeamListComponent } from './components/team-list/team-list.component';
import { TeamStatsComponent } from './components/team-stats/team-stats.component';
import { linkOf, mailOf } from './invitation-link';
import type { TeamInvitation, TeamMember, TeamOverview, TeamStats } from './team-page.interfaces';
import { TeamPageService } from './team-page.service';

const forbidden = 403;
const notFound = 404;
const noLicense = 409;

const messages = new Map([
  [forbidden, 'Dit scherm is alleen voor teambeheerders.'],
  [notFound, 'Deze link of dit lid is niet meer beschikbaar. De lijst is bijgewerkt.'],
  [noLicense, 'Er is geen licentie vrij. Verwijder eerst een ongebruikte link of trek de toegang van een lid in.'],
]);

@Component({
  selector: 'gm-team-page',
  imports: [TeamInviteComponent, TeamLicensesComponent, TeamListComponent, TeamStatsComponent],
  templateUrl: './team-page.component.html',
  styleUrl: './team-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPageComponent {
  protected readonly overview = signal<TeamOverview | null>(null);
  protected readonly stats = signal<TeamStats | null>(null);
  protected readonly statsFailed = signal(false);
  protected readonly newLink = signal('');
  protected readonly label = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // The mail link belongs to the new link, as long as that invitation is still open.
  protected readonly newMail = computed(() => {
    const overview = this.overview();
    const invitation = overview?.invitations.find(item => linkOf(item) === this.newLink());

    return overview && invitation ? mailOf(invitation, overview.team) : '';
  });

  protected readonly linkOf = linkOf;
  private readonly team = inject(TeamPageService);

  public constructor() {
    this.retry();
  }

  protected retry(): void {
    this.error.set('');
    this.load();
  }

  protected invite(label: string): void {
    this.change(this.team.invite(label), (invitation) => {
      this.label.set('');
      this.newLink.set(linkOf(invitation));
      this.notice.set(`De link voor ${invitation.label} is gemaakt.`);
    });
  }

  protected deleteInvitation(invitation: TeamInvitation): void {
    this.change(this.team.deleteInvitation(invitation.id), () => {
      if (this.newLink() === linkOf(invitation)) {
        this.newLink.set('');
      }

      this.notice.set(`De link voor ${invitation.label} is verwijderd. De licentie is weer vrij.`);
    });
  }

  protected revokeMember(member: TeamMember): void {
    this.change(this.team.revokeMember(member.id), () => {
      this.notice.set(`De toegang van ${member.firstName} ${member.lastName} is ingetrokken.`);
    });
  }

  protected async copy(link: string): Promise<void> {
    this.error.set('');
    this.notice.set('');

    try {
      await navigator.clipboard.writeText(link);
      this.notice.set('De link is gekopieerd.');
    }
    catch {
      this.newLink.set(link);
      this.error.set('Kopiëren is niet gelukt. Selecteer de link hieronder en kopieer hem zelf.');
    }
  }

  // The figures are about complete weeks, so they are read once. The rest of the page works without them.
  protected loadStats(): void {
    this.statsFailed.set(false);

    this.team.stats().subscribe({
      next: (stats) => { this.stats.set(stats); },
      error: () => { this.statsFailed.set(true); },
    });
  }

  private load(): void {
    this.busy.set(true);

    this.team.overview().subscribe({
      next: (overview) => {
        this.overview.set(overview);
        this.busy.set(false);

        if (this.stats() === null && !this.statsFailed()) {
          this.loadStats();
        }
      },
      error: (error: unknown) => {
        this.fail(error);
      },
    });
  }

  // After every change the list and the licences are read again, so the numbers always match the database.
  private change<T>(request: Observable<T>, done: (result: T) => void): void {
    if (this.busy()) {
      return;
    }

    this.busy.set(true);
    this.error.set('');
    this.notice.set('');

    request.subscribe({
      next: (result) => {
        done(result);
        this.load();
      },
      error: (error: unknown) => {
        this.fail(error);

        if (error instanceof HttpErrorResponse && messages.has(error.status)) {
          this.load();
        }
      },
    });
  }

  private fail(error: unknown): void {
    const known = error instanceof HttpErrorResponse ? messages.get(error.status) : undefined;

    this.busy.set(false);
    this.error.set(known ?? 'Er ging iets mis. Probeer het opnieuw.');
  }
}
