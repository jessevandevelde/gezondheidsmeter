import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { LoginPageService } from '../login-page/login-page.service';

@Component({
  selector: 'gm-history-page',
  templateUrl: './history-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryPageComponent {
  protected readonly session = inject(LoginPageService);
  protected readonly days = [
    { date: '9 december', score: 78, detail: 'Beweging 82 · Slaap 74' },
    { date: '8 december', score: 74, detail: 'Beweging 76 · Slaap 72' },
    { date: '7 december', score: 70, detail: 'Beweging 72 · Slaap 68' },
  ];

  protected readonly selected = signal<(typeof this.days)[number] | null>(null);
}
