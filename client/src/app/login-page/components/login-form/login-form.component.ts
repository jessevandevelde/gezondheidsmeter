import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { LoginCredentials } from '../../login-page.interfaces';

@Component({
  selector: 'gm-login-form',
  templateUrl: './login-form.component.html',
  styleUrl: './login-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginFormComponent {
  public readonly busy = input.required<boolean>();
  public readonly error = input.required<string>();
  public readonly credentialsSubmitted = output<LoginCredentials>();

  protected submit(event: SubmitEvent, email: string, password: string): void {
    event.preventDefault();
    this.credentialsSubmitted.emit({ email, password });
  }
}
