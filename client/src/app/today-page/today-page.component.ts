import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LoginPageService } from '../login-page/login-page.service';

@Component({
  selector: 'gm-today-page',
  imports: [RouterLink],
  templateUrl: './today-page.component.html',
  styleUrl: './today-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayPageComponent {
  protected readonly session = inject(LoginPageService);
  protected readonly date = new Intl.DateTimeFormat('nl-NL', { dateStyle: 'full', timeZone: 'Europe/Amsterdam' }).format(new Date());
  protected readonly days = ['M', 'D', 'W', 'D', 'V', 'Z', 'Z'];
  protected readonly themes = [
    { name: 'Werk & studie', score: 82 },
    { name: 'Sport & beweging', score: 78 },
    { name: 'Voeding', score: 76 },
    { name: 'Alcohol', score: 90 },
    { name: 'Roken & drugs', score: 100 },
    { name: 'Slaap', score: 64 },
  ];

  public constructor() {
    this.session.restore().subscribe();
  }
}
