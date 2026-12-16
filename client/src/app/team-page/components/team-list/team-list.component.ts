import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { mailOf } from '../../invitation-link';
import type { TeamInvitation, TeamMember } from '../../team-page.interfaces';

interface Confirmation {
  title: string
  text: string
  action: string
  run: () => void
}

const dateFormat = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'long', timeZone: 'Europe/Amsterdam' });

@Component({
  selector: 'gm-team-list',
  templateUrl: './team-list.component.html',
  styleUrl: './team-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamListComponent {
  public readonly invitations = input.required<TeamInvitation[]>();
  public readonly members = input.required<TeamMember[]>();
  public readonly team = input.required<string>();
  public readonly busy = input.required<boolean>();
  public readonly copied = output<TeamInvitation>();
  public readonly invitationDeleted = output<TeamInvitation>();
  public readonly memberRevoked = output<TeamMember>();

  protected readonly active = computed(() => this.members().filter(member => member.revokedAt === null));
  protected readonly revoked = computed(() => this.members().filter(member => member.revokedAt !== null));
  protected readonly mailOf = mailOf;
  protected readonly confirmation = signal<Confirmation | null>(null);

  protected dateOf(value: string | null): string {
    return value === null ? '' : dateFormat.format(new Date(value));
  }

  protected askDelete(invitation: TeamInvitation, dialog: HTMLDialogElement): void {
    this.ask(dialog, {
      title: 'Link verwijderen?',
      text: `De link voor ${invitation.label} werkt daarna niet meer. De licentie komt weer vrij.`,
      action: 'Link verwijderen',
      run: () => { this.invitationDeleted.emit(invitation); },
    });
  }

  protected askRevoke(member: TeamMember, dialog: HTMLDialogElement): void {
    this.ask(dialog, {
      title: 'Toegang intrekken?',
      text: `${member.firstName} ${member.lastName} wordt overal uitgelogd en kan niet meer inloggen. `
        + 'Je kunt dit hier niet ongedaan maken.',
      action: 'Toegang intrekken',
      run: () => { this.memberRevoked.emit(member); },
    });
  }

  protected confirm(dialog: HTMLDialogElement): void {
    const confirmation = this.confirmation();

    dialog.close();
    confirmation?.run();
  }

  private ask(dialog: HTMLDialogElement, confirmation: Confirmation): void {
    this.confirmation.set(confirmation);
    dialog.showModal();
  }
}
