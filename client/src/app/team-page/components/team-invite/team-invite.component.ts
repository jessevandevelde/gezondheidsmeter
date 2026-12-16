import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

@Component({
  selector: 'gm-team-invite',
  templateUrl: './team-invite.component.html',
  styleUrl: './team-invite.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamInviteComponent {
  public readonly available = input.required<number>();
  public readonly busy = input.required<boolean>();
  public readonly link = input.required<string>();
  public readonly mail = input.required<string>();
  public readonly label = model.required<string>();
  public readonly invited = output<string>();
  public readonly copied = output<string>();

  protected submit(event: SubmitEvent): void {
    event.preventDefault();

    const label = this.label().trim();

    if (label) {
      this.invited.emit(label);
    }
  }
}
